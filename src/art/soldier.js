/**
 * 士兵工厂 · 完整逐帧动画方案
 * ------------------------------------------------------------------
 * 按逐帧开发约定（替代旧骨骼分层方案）：
 *   - 每一动画帧是一张完整独立角色透明 PNG（角色+武器同帧绘制完整）；
 *   - 引擎按帧数组顺序播放，禁止骨骼 rig / BVH / IK / 插值补间；
 *   - 触发式动作完整播放整条帧序列再切回基础循环；
 *   - 动作切换用双层短过渡淡入淡出（0.12s）。
 *
 * 渲染实现（勿改回 Sprite 版）：
 *   1) 用 Y 轴 billboard 的 Mesh + DoubleSide，不用 THREE.Sprite。Sprite 的
 *      shader 用 length(modelMatrix[0]) 取宽度，负 scale.x 会被取绝对值 →
 *      水平镜像永远不生效，角色只能维持素材里那个固定的侧身朝右方向。
 *   2) MeshBasicMaterial 必须 DoubleSide：scale.x 取负会翻转三角形绕序，
 *      FrontSide 会把镜像后的角色整个剔除（又是一个「零报错的隐形」坑）。
 *   3) footY 是「从画布顶部数的行号」，换算成 UV 锚点必须用 1 - footY/FRAME_H；
 *      Mesh 用 mesh.position.y = (0.5 - anchorY) * scaleH 让脚底落在世界 y=0。
 *   4) group.rotation.y 由玩法层设置（驱动 muzzle），visual.rotation.y 要减掉它，
 *      否则 billboard 会跟着玩法朝向一起转。
 *   5) 资源路径走 artUrl()（单文件版内联），缺素材目录走 FRAME_ALIASES 回退。
 */

import * as THREE from "three";
import { createFrameAnimator, ANIM_CONFIG } from "../core/animator.js";
import { artUrl } from "./assets.js";
import {
  FRAMES_MANIFEST,
  FRAME_ALIASES,
  FRAME_PROFILES,
  DEFAULT_FRAME_PROFILE,
  FALLBACK_FRAME_WHO,
} from "./frames_manifest.js";

const FRAME_W = 512, FRAME_H = 640;   // 帧画布（美术管线统一输出）
const BODY_H = 1.72;                  // 角色世界身高（米）

const loader = new THREE.TextureLoader();
const texCache = new Map();
const QUAD = new THREE.PlaneGeometry(1, 1); // 共享几何，锚点靠 mesh.position.y
const _wp = new THREE.Vector3();

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 解析实际使用的素材目录：已有立绘优先，其次别名回退，最后兜底 */
function resolveWho(who) {
  if (FRAMES_MANIFEST[who]) return who;
  const alias = FRAME_ALIASES[who];
  if (alias && FRAMES_MANIFEST[alias]) return alias;
  return FALLBACK_FRAME_WHO;
}

/** 按清单加载某角色的全部动作帧纹理；未加载完成时纹理为 null（渲染层跳过） */
function loadFrames(dir) {
  const sets = FRAMES_MANIFEST[dir] || {};
  const out = {};
  for (const [action, files] of Object.entries(sets)) {
    out[action] = files.map((f) => {
      const key = `frames/${dir}/${f}`;
      if (!texCache.has(key)) {
        const tex = loader.load(artUrl(key));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        texCache.set(key, tex);
      }
      return texCache.get(key);
    });
  }
  return out;
}

/** 兵种色：把配置的迷彩深色提亮后当整体色调，避免整张立绘被压成黑影 */
function makeTint(value) {
  const c = new THREE.Color(0xffffff);
  if (!value) return c;
  try {
    c.set(value).lerp(new THREE.Color(0xffffff), 0.35);
  } catch (e) {
    c.set(0xffffff);
  }
  return c;
}

function makeFrameMaterial(tint) {
  return new THREE.MeshBasicMaterial({
    map: null,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,   // 负 scale.x 镜像后仍可见
    opacity: 0,               // 首帧纹理绑定前不可见，防素材缺失冒白块
    color: tint.clone(),
    fog: false,
  });
}

export function createSoldier(opts = {}) {
  const dir = resolveWho(opts.who || "player_rifle");
  const frames = loadFrames(dir);
  const animator = createFrameAnimator(frames);
  const tint = makeTint(opts.tint);

  const group = new THREE.Group();
  const s = Number(opts.scale) > 0 ? Number(opts.scale) : 1;
  group.scale.setScalar(s);

  // visual 只承载画面；group 的 rotation.y 留给玩法层驱动枪口锚点
  const visual = new THREE.Group();
  group.add(visual);

  const matA = makeFrameMaterial(tint);
  const matB = makeFrameMaterial(tint);
  const meshA = new THREE.Mesh(QUAD, matA);
  const meshB = new THREE.Mesh(QUAD, matB);
  meshA.renderOrder = 3;
  meshB.renderOrder = 2;
  meshA.frustumCulled = false;
  meshB.frustumCulled = false;
  visual.add(meshB);
  visual.add(meshA);

  // 用该套素材的内容包围盒归一：脚底对齐世界 y=0，站立内容高度 = BODY_H
  const profile = FRAME_PROFILES[dir] || DEFAULT_FRAME_PROFILE;
  const contentH = Math.max(1, profile.footY - profile.contentTop);
  const scaleH = BODY_H * FRAME_H / contentH;
  const scaleW = FRAME_W * scaleH / FRAME_H;
  const anchorY = 1 - profile.footY / FRAME_H;   // 顶部行号 -> UV（0 在底部）
  const anchorOffset = (0.5 - anchorY) * scaleH;
  meshA.scale.set(scaleW, scaleH, 1);
  meshB.scale.copy(meshA.scale);
  meshA.position.y = anchorOffset;
  meshB.position.y = anchorOffset;

  // 枪口锚点（_muzzleWorld / effects 依赖 rig.weapon.userData.muzzle）
  const weapon = new THREE.Object3D();
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 1.3, 0.42);
  weapon.add(muzzle);
  weapon.userData.muzzle = muzzle;
  group.add(weapon);

  const state = {
    fadeT: 0,
    dead: false,
    disposed: false,
    camera: null,
    flip: 1,         // 1 = 素材原始朝右，-1 = 水平镜像朝左
    yawOffset: 0,    // 相对 billboard 的有限偏航，做出「转身」的透视变化
    bob: 0,
  };

  /** 朝向：dirX/dirZ 是角色世界朝向；按与相机的关系决定镜像与偏航（带滞回防抖） */
  function face(dirX, dirZ, camera, turnHint = 0) {
    if (state.disposed || !camera) return;
    state.camera = camera;
    const fl = Math.hypot(dirX, dirZ) || 1;
    const fx = dirX / fl, fz = dirZ / fl;
    group.getWorldPosition(_wp);
    const tx = camera.position.x - _wp.x, tz = camera.position.z - _wp.z;
    const tl = Math.hypot(tx, tz) || 1;
    const ux = tx / tl, uz = tz / tl;
    // 相机右轴（世界 XZ 平面）
    const rightX = uz, rightZ = -ux;
    const dot = fx * rightX + fz * rightZ;
    if (dot > 0.14) state.flip = 1;
    else if (dot < -0.14) state.flip = -1;
    // 叉积给出「朝左还是朝右转身」，限制在 ±0.42rad，避免平面被压成一条线
    const cross = ux * fz - uz * fx;
    // turnHint：玩法层的转向提示（玩家转视角时用），让侧身素材也有 3/4 透视变化
    state.yawOffset = clamp(cross * 0.30 + clamp(turnHint, -1, 1) * 0.30, -0.45, 0.45);
  }

  function applyBillboard(dt) {
    if (!state.camera) return;
    group.getWorldPosition(_wp);
    const dx = state.camera.position.x - _wp.x;
    const dz = state.camera.position.z - _wp.z;
    const yaw = Math.atan2(dx, dz);
    // 减掉 group 自身旋转，visual 的世界朝向才等于 billboard + 偏航
    visual.rotation.y = yaw - group.rotation.y + state.yawOffset;
    const lean = animator.isRunning() ? -0.035 * state.flip : 0;
    visual.rotation.z += (lean - visual.rotation.z) * Math.min(1, dt * 8);
  }

  // 每半个跑步循环一次落脚步点，交给玩法层生成扬尘
  animator.onStep = (step, strength) => {
    if (!opts.onFootstep || state.disposed) return;
    group.getWorldPosition(_wp);
    opts.onFootstep(_wp, strength);
  };

  const rig = {
    group,
    weapon,
    animator,
    userData: {},
    face,

    /** 每帧更新：dt 秒；speedNorm 0~1 移动强度 */
    update(dt, speedNorm = 0) {
      if (state.disposed) return;
      animator.update(dt, speedNorm);
      applyBillboard(dt);

      // 水平镜像（Sprite 做不到，Mesh 可以）
      const sx = scaleW * state.flip;
      if (meshA.scale.x !== sx) {
        meshA.scale.x = sx;
        meshB.scale.x = sx;
      }

      // 跑步起伏：与动画相位同步，脚落地时最低、蹬地时最高
      const targetBob = animator.isRunning()
        ? Math.abs(Math.sin(animator.phase * Math.PI * 2)) * 0.055 * Math.min(1, speedNorm)
        : 0;
      state.bob += (targetBob - state.bob) * Math.min(1, dt * 14);
      visual.position.y = state.bob;

      // B 层淡出推进（与纹理是否加载完无关，避免切换卡住）
      if (state.fadeT > 0) {
        state.fadeT -= dt;
        const k = Math.max(0, state.fadeT / ANIM_CONFIG.transition);
        matB.opacity = k * k * (3 - 2 * k);
        if (state.fadeT <= 0) {
          matB.opacity = 0;
          matB.map = null;
          matB.needsUpdate = true;
        }
      }

      const tex = animator.texture;
      if (!tex || !tex.image) return;
      if (animator.switched && matA.map !== tex) {
        if (matA.map) {
          matB.map = matA.map;
          matB.opacity = 1;
          matB.needsUpdate = true;
          state.fadeT = ANIM_CONFIG.transition;
        }
        matA.map = tex;
        matA.opacity = 1;
        matA.needsUpdate = true;
      }
    },

    fire() { animator.play("shoot"); },
    reload() { animator.play("reload"); },
    hit() { animator.play("hit"); },
    melee() { animator.play("melee"); },
    throw() { animator.play("throw"); },
    die() {
      animator.play("death");
      state.dead = true;
    },
    isDead() { return state.dead; },
    deathSettled() {
      return state.dead && animator.texture === lastOf(frames.death);
    },
    dispose() {
      state.disposed = true;
      group.removeFromParent();
      matA.dispose();
      matB.dispose();
    },
  };

  function lastOf(arr) { return arr && arr.length ? arr[arr.length - 1] : null; }

  return rig;
}
