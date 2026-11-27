/**
 * 载具工厂（全新绘制位图版）
 * ------------------------------------------------------------------
 * 全部为 AI 重绘的透明 PNG 精灵，不含任何几何拼接的车身/旋翼/履带。
 * 保留参考工程需要的 userData 锚点：turret / barrel / muzzle / mg /
 * rotorMain / rotorTail / turrets —— 弹道与旋翼动画逻辑完全不变。
 */

import * as THREE from "three";
import { makeSprite, fullTexture, groundSprite } from "./assets.js";

/* 直升机旋翼：用程序化绘制的「运动模糊盘」贴图（真实渲染的旋翼模糊，非几何拼接） */
function rotorTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);
  // 水平模糊椭圆（主旋翼侧视观感）
  for (let i = 0; i < 60; i++) {
    const k = i / 60;
    ctx.globalAlpha = 0.05 * (1 - k * 0.4);
    ctx.fillStyle = "#d8cdb4";
    ctx.beginPath();
    ctx.ellipse(128, 128, 120 * (1 - k * 0.05), 14 * (1 - k * 0.5), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 中心轴帽
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = "#3a352c";
  ctx.beginPath();
  ctx.ellipse(128, 128, 10, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BOSS_SPRITE = {
  apc: ["boss_apc_still.png", 6.0, 3.6],
  helicopter: ["boss_helicopter_still.png", 6.8, 3.6],
  tank: ["boss_tank_still.png", 6.6, 3.8],
  fortress: ["boss_fortress_still.png", 7.6, 4.8]
};

function anchors(g, y = 1.6) {
  const turret = new THREE.Group();
  turret.position.set(0, y + 0.5, 0);
  g.add(turret);
  const barrel = new THREE.Group();
  barrel.position.set(0, y + 0.5, 1.2);
  g.add(barrel);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, y + 0.45, 2.4);
  g.add(muzzle);
  const mg = new THREE.Group();
  mg.position.set(-0.8, y + 0.8, 0.6);
  g.add(mg);
  const turrets = [turret, mg];
  g.userData = { turret, barrel, muzzle, mg, turrets };
  return g.userData;
}

function bossGroup(type) {
  const g = new THREE.Group();
  const [file, w, h] = BOSS_SPRITE[type];
  const s = makeSprite(file, w, h);
  s.position.set(0, h * 0.48, 0);
  s.renderOrder = 3;
  g.add(s);
  g.userData.body = s;
  anchors(g, h * 0.5);
  if (type === "helicopter") {
    const rotorMain = new THREE.Group();
    rotorMain.position.set(0, h * 0.82, 0);
    g.add(rotorMain);
    // 主旋翼：水平放置的「运动模糊盘」贴图四边形（随物理绕 Y 旋转）
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.1, w * 0.16),
      new THREE.MeshBasicMaterial({
        map: rotorTexture(), transparent: true, depthWrite: false,
        opacity: 0.7, side: THREE.DoubleSide, fog: false
      })
    );
    disc.rotation.x = -Math.PI / 2;
    rotorMain.add(disc);
    // 尾旋翼
    const rotorTail = new THREE.Group();
    rotorTail.position.set(0, h * 0.62, -w * 0.42);
    g.add(rotorTail);
    const tail = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.1),
      new THREE.MeshBasicMaterial({ map: rotorTexture(), transparent: true, depthWrite: false, opacity: 0.6, side: THREE.DoubleSide, fog: false })
    );
    tail.rotation.x = -Math.PI / 2;
    rotorTail.add(tail);
    g.userData.rotorMain = rotorMain;
    g.userData.rotorTail = rotorTail;
  }
  return g;
}

export function createAPC() { return bossGroup("apc"); }
export function createHelicopter() { return bossGroup("helicopter"); }
export function createTank() { return bossGroup("tank"); }
export function createFortress() { return bossGroup("fortress"); }

/* ---------- 场景残骸（菜单与战场共用，内容底边精确落地） ---------- */
function wreck(file, w, h) {
  const g = new THREE.Group();
  const { sprite: s } = groundSprite(file, h);
  g.add(s);
  g.userData.body = s;
  return g;
}

export function createCar(opts = {}) {
  const g = wreck(opts.burnt ? "prop_wreck_car_damaged.png" : "prop_wreck_car.png", 3.6, 2.0);
  return g;
}
export function createMotorcycle() {
  return wreck("prop_motorcycle.png", 2.6, 1.6);
}
export function createTruck(opts = {}) {
  return wreck(opts.burnt ? "prop_truck_damaged.png" : "prop_truck.png", 5.0, 2.8);
}

export default { createAPC, createHelicopter, createTank, createFortress, createCar, createMotorcycle, createTruck };
