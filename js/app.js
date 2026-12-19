import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* ============================================================
 * 数据：模型库 / 骨骼 / 任务单
 * ============================================================ */
const MODEL_LIBRARY = [
  { name: 'character-rigged.glb', size: '3.61 MB', tag: 'bind', tagText: '绑定' },
  { name: 'body-low.glb',         size: '1.75 MB', tag: 'low',  tagText: '低模' },
  { name: 'head-low.glb',         size: '2.59 MB', tag: 'low',  tagText: '低模' },
  { name: 'body-uv.glb',         size: '6.82 MB', tag: 'uv',   tagText: 'UV/贴图' },
  { name: 'head-uv.glb',          size: '7.45 MB', tag: 'uv',   tagText: 'UV/贴图' },
  { name: 'body-hi.glb',          size: '8.17 MB', tag: 'hi',   tagText: '高模' },
  { name: 'head-hi.glb',          size: '12.45 MB', tag: 'hi',  tagText: '高模' },
];

const BONE_LIST = [
  'Root', 'Hip', 'Pelvis', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_ToeBase',
  'L_CalfTwist01', 'L_ThighTwist02', 'R_Thigh', 'R_ThighTwist01', 'R_ThighTwist02',
  'R_Calf', 'R_Foot', 'R_ToeBase', 'Neck', 'Head', 'L_Shoulder', 'R_Shoulder',
  'L_Arm', 'R_Arm'
];

let TASKS = [
  { name: '低模 · head-low.glb、body-low.glb', status: '待处理' },
  { name: '高模 · head-hi.glb、body-hi.glb', status: '待处理' },
];

/* ============================================================
 * 页面渲染：模型库卡片 / 骨骼按钮 / 任务单
 * ============================================================ */
const modelListEl = document.getElementById('modelList');
const boneGridEl = document.getElementById('boneGrid');
const taskListEl = document.getElementById('taskList');

function renderModelList() {
  modelListEl.innerHTML = '';
  MODEL_LIBRARY.forEach((m, i) => {
    const card = document.createElement('div');
    card.className = 'model-card';
    card.innerHTML = `
      <div class="card-top">
        <input type="checkbox" class="check" />
        <div>
          <div class="card-name">${m.name}<span class="tag ${m.tag}">${m.tagText}</span></div>
          <div class="card-meta">GLB · ${m.size}</div>
        </div>
      </div>
      <div class="card-actions">
        <button class="mini-btn" data-act="add" data-i="${i}">加入</button>
        <button class="mini-btn" data-act="export" data-i="${i}">导出</button>
        <button class="mini-btn del" data-act="del" data-i="${i}">删除</button>
      </div>`;
    modelListEl.appendChild(card);
  });
}

function renderBones() {
  boneGridEl.innerHTML = '';
  BONE_LIST.forEach((b, i) => {
    const chip = document.createElement('button');
    chip.className = 'bone-chip' + (i === 0 ? ' selected' : '');
    chip.textContent = b;
    chip.onclick = () => {
      boneGridEl.querySelectorAll('.bone-chip').forEach(c => c.classList.remove('selected'));
      chip.classList.add('selected');
    };
    boneGridEl.appendChild(chip);
  });
}

function renderTasks() {
  taskListEl.innerHTML = '';
  TASKS.forEach(t => {
    const li = document.createElement('li');
    li.className = 'task-item';
    li.innerHTML = `<span class="task-name">${t.name}</span><span class="task-status">${t.status}</span>`;
    taskListEl.appendChild(li);
  });
}

renderModelList();
renderBones();
renderTasks();

/* ============================================================
 * 轻提示
 * ============================================================ */
function toast(text) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);background:#1b222c;border:1px solid #2f81f7;color:#d7dde5;padding:8px 14px;border-radius:8px;font-size:12px;z-index:9999;';
    document.body.appendChild(el);
  }
  el.textContent = text;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.remove(), 2200);
}

/* ============================================================
 * Three.js 场景
 * ============================================================ */
const canvas = document.getElementById('viewport');
const wrap = canvas.parentElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0d11);

// 两套相机：透视 / 正交
const perspCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
perspCam.position.set(0, 1.2, 3.4);
const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
orthoCam.position.copy(perspCam.position);
let useOrtho = false;

const controls = new OrbitControls(perspCam, canvas);
controls.target.set(0, 0.9, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

// 灯光
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
keyLight.position.set(2, 3, 4);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x88aaff, 0.6);
rimLight.position.set(-3, 2, -2);
scene.add(rimLight);

// 地面网格
const grid = new THREE.GridHelper(6, 24, 0x2a333e, 0x1a212b);
scene.add(grid);

// 占位角色
let character = null;
let bonesHelper = null;
let boxHelper = null;

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.05, ...opts });
}

function buildPlaceholder() {
  const g = new THREE.Group();

  // 头（粉发）
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 32), mat(0xf2a0d0));
  head.position.set(0, 1.62, 0);
  g.add(head);

  // 躯干（水手服白）
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.46, 0.22), mat(0xf2f4f8));
  torso.position.set(0, 1.12, 0);
  g.add(torso);

  // 水手领 + 蝴蝶结
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.24), mat(0x3b4a8a));
  collar.position.set(0, 1.3, 0.02);
  g.add(collar);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), mat(0x2f3f7a));
  bow.position.set(0, 1.2, 0.13);
  g.add(bow);

  // 裙子
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.28, 8), mat(0x3b4a8a));
  skirt.position.set(0, 0.8, 0);
  g.add(skirt);

  // 手臂（T-pose）
  const armGeo = new THREE.CapsuleGeometry(0.07, 0.5, 4, 8);
  const armL = new THREE.Mesh(armGeo, mat(0xf2f4f8));
  armL.rotation.z = Math.PI / 2;
  armL.position.set(-0.55, 1.28, 0);
  g.add(armL);
  const armR = new THREE.Mesh(armGeo, mat(0xf2f4f8));
  armR.rotation.z = Math.PI / 2;
  armR.position.set(0.55, 1.28, 0);
  g.add(armR);

  // 腿（黑丝）
  const legGeo = new THREE.CapsuleGeometry(0.08, 0.55, 4, 8);
  const legL = new THREE.Mesh(legGeo, mat(0x2b2b33));
  legL.position.set(-0.12, 0.42, 0);
  g.add(legL);
  const legR = new THREE.Mesh(legGeo, mat(0x2b2b33));
  legR.position.set(0.12, 0.42, 0);
  g.add(legR);

  // 鞋
  const shoeGeo = new THREE.BoxGeometry(0.12, 0.07, 0.2);
  const shoeL = new THREE.Mesh(shoeGeo, mat(0x6b4a3a));
  shoeL.position.set(-0.12, 0.05, 0.03);
  g.add(shoeL);
  const shoeR = new THREE.Mesh(shoeGeo, mat(0x6b4a3a));
  shoeR.position.set(0.12, 0.05, 0.03);
  g.add(shoeR);

  // 底部红色坐标标记
  const marker = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), mat(0xe5484d, { emissive: 0x5a1416 }));
  marker.position.set(0, 0.02, 0);
  g.add(marker);

  scene.add(g);
  return g;
}

// 骨骼辅助：骨点 + 连线
const BONE_POINTS = {
  Root: [0, 0.02, 0], Hip: [0, 0.85, 0], Spine: [0, 1.15, 0],
  Neck: [0, 1.45, 0], Head: [0, 1.68, 0],
  L_Shoulder: [-0.3, 1.3, 0], L_Arm: [-0.55, 1.3, 0], L_Hand: [-0.85, 1.3, 0],
  R_Shoulder: [0.3, 1.3, 0], R_Arm: [0.55, 1.3, 0], R_Hand: [0.85, 1.3, 0],
  L_Thigh: [-0.12, 0.62, 0], L_Calf: [-0.12, 0.3, 0], L_Foot: [-0.12, 0.05, 0],
  R_Thigh: [0.12, 0.62, 0], R_Calf: [0.12, 0.3, 0], R_Foot: [0.12, 0.05, 0],
};
const BONE_LINKS = [
  ['Root', 'Hip'], ['Hip', 'Spine'], ['Spine', 'Neck'], ['Neck', 'Head'],
  ['Spine', 'L_Shoulder'], ['L_Shoulder', 'L_Arm'], ['L_Arm', 'L_Hand'],
  ['Spine', 'R_Shoulder'], ['R_Shoulder', 'R_Arm'], ['R_Arm', 'R_Hand'],
  ['Hip', 'L_Thigh'], ['L_Thigh', 'L_Calf'], ['L_Calf', 'L_Foot'],
  ['Hip', 'R_Thigh'], ['R_Thigh', 'R_Calf'], ['R_Calf', 'R_Foot'],
];

function buildBones() {
  const group = new THREE.Group();
  const ballGeo = new THREE.SphereGeometry(0.025, 12, 12);
  const ballMat = mat(0xf7d74a, { emissive: 0x4a3f10 });
  Object.entries(BONE_POINTS).forEach(([name, p]) => {
    const b = new THREE.Mesh(ballGeo, ballMat);
    b.position.set(...p);
    group.add(b);
  });
  const linePts = [];
  BONE_LINKS.forEach(([a, b]) => {
    linePts.push(new THREE.Vector3(...BONE_POINTS[a]), new THREE.Vector3(...BONE_POINTS[b]));
  });
  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x39c5cf }));
  group.add(lines);
  scene.add(group);
  return group;
}

character = buildPlaceholder();
bonesHelper = buildBones();
boxHelper = new THREE.BoxHelper(character, 0x39c5cf);
scene.add(boxHelper);

/* ---- 视口尺寸自适应 ---- */
function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false);
  perspCam.aspect = w / h;
  perspCam.updateProjectionMatrix();
  const frustum = 2.4;
  orthoCam.left = -frustum * w / h;
  orthoCam.right = frustum * w / h;
  orthoCam.top = frustum / 2;
  orthoCam.bottom = -frustum / 2;
  orthoCam.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(wrap);
resize();

/* ---- 渲染循环 ---- */
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, useOrtho ? orthoCam : perspCam);
}
animate();

/* ---- 相机切换 / 归位 / 存位置 ---- */
function setCamera(mode) {
  useOrtho = mode === 'ortho';
  controls.object = useOrtho ? orthoCam : perspCam;
  controls.update();
}
const savedPos = { pos: new THREE.Vector3(0, 1.2, 3.4), target: new THREE.Vector3(0, 0.9, 0) };

document.getElementById('btnOrtho').onclick = () => {
  setCamera(useOrtho ? 'persp' : 'ortho');
  toast(useOrtho ? '已切换为正交视图' : '已切换为透视视图');
};
document.getElementById('btnResetView').onclick = () => {
  const cam = useOrtho ? orthoCam : perspCam;
  cam.position.copy(savedPos.pos);
  controls.target.copy(savedPos.target);
  controls.update();
};
document.getElementById('btnSaveView').onclick = () => {
  const cam = useOrtho ? orthoCam : perspCam;
  savedPos.pos.copy(cam.position);
  savedPos.target.copy(controls.target);
  toast('已保存当前视角位置');
};
let uvWire = false;
document.getElementById('btnShowUV').onclick = () => {
  uvWire = !uvWire;
  character.traverse(o => {
    if (o.material) {
      const arr = Array.isArray(o.material) ? o.material : [o.material];
      arr.forEach(m => m.wireframe = uvWire);
    }
  });
  toast(uvWire ? '已切换 UV 线框视图' : '已恢复实体材质');
};
document.getElementById('btnClear').onclick = () => {
  if (character) scene.remove(character);
  if (bonesHelper) scene.remove(bonesHelper);
  if (boxHelper) scene.remove(boxHelper);
  character = buildPlaceholder();
  bonesHelper = buildBones();
  boxHelper = new THREE.BoxHelper(character, 0x39c5cf);
  scene.add(boxHelper);
  toast('视口已清空并重置为占位模型');
};
document.getElementById('btnClose').onclick = () => toast('演示版：关闭按钮仅作占位');

/* ---- 阶段标签切换 ---- */
const stageTabs = document.getElementById('stageTabs');
stageTabs.querySelectorAll('.stage-tab').forEach(t => {
  t.onclick = () => {
    stageTabs.querySelectorAll('.stage-tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    document.getElementById('statusStage').textContent = t.dataset.stage;
    toast(`已切换到「${t.dataset.stage}」阶段`);
  };
});

/* ---- 模型库按钮 ---- */
modelListEl.addEventListener('click', e => {
  const btn = e.target.closest('.mini-btn');
  if (!btn) return;
  const i = Number(btn.dataset.i);
  const m = MODEL_LIBRARY[i];
  const act = btn.dataset.act;
  if (act === 'add') {
    document.getElementById('statusModel').textContent = m.name;
    document.getElementById('statusCount').textContent = '1';
    toast(`已载入 ${m.name} 到视口`);
  } else if (act === 'export') {
    toast(`已加入导出任务：${m.name}`);
  } else if (act === 'del') {
    MODEL_LIBRARY.splice(i, 1);
    renderModelList();
    toast(`已删除 ${m.name}`);
  }
});

/* ---- 上传本地 GLB ---- */
const fileInput = document.getElementById('fileInput');
function pickFile() { fileInput.click(); }
document.getElementById('btnImport').onclick = pickFile;
document.getElementById('btnUploadFloat').onclick = pickFile;

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  new GLTFLoader().load(url, gltf => {
    if (character) scene.remove(character);
    if (boxHelper) scene.remove(boxHelper);
    const model = gltf.scene;
    // 归一化缩放到约 1.7 高
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const scale = 1.7 / (size.y || 1);
    model.scale.setScalar(scale);
    const box2 = new THREE.Box3().setFromObject(model);
    const center = box2.getCenter(new THREE.Vector3());
    model.position.sub(center);
    model.position.y += 0.85;
    character = model;
    boxHelper = new THREE.BoxHelper(character, 0x39c5cf);
    scene.add(character);
    scene.add(boxHelper);
    document.getElementById('rigModelName').textContent = file.name;
    document.getElementById('statusModel').textContent = file.name;
    toast(`已载入 ${file.name}`);
  }, undefined, () => toast('模型加载失败，请确认是有效的 GLB / glTF 文件'));
  fileInput.value = '';
});

/* ---- 骨骼开关 / 姿势 ---- */
document.getElementById('toggleBone').onchange = function () {
  bonesHelper.visible = !this.checked;
};
document.getElementById('btnResetPose').onclick = () => {
  document.getElementById('rotX').value = 0;
  document.getElementById('rotY').value = 0;
  document.getElementById('rotZ').value = 0;
  toast('姿势已全部还原');
};
document.getElementById('btnExportPose').onclick = () => toast('已生成当前姿势（演示版占位）');

/* ---- 任务单 ---- */
document.getElementById('btnGenTask').onclick = () => {
  TASKS.push({ name: `绑定 · ${document.getElementById('rigModelName').textContent}`, status: '待处理' });
  renderTasks();
  toast('已生成导出任务单');
};
document.getElementById('btnTaskDir').onclick = () => toast('任务单目录：项目 exports（演示版占位）');
document.getElementById('btnTaskRefresh').onclick = renderTasks;
document.getElementById('btnRefresh').onclick = () => { renderModelList(); toast('模型库已刷新'); };
document.getElementById('btnExportDir').onclick = () => toast('导出夹：项目 exports（演示版占位）');

/* ---- 底部子标签 ---- */
document.querySelectorAll('.sub-tab').forEach(t => {
  t.onclick = () => {
    document.querySelectorAll('.sub-tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
  };
});
