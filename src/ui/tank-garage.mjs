import engine from '../core/game-engine.mjs';
import { roleColor } from '../render/canvas-renderer.mjs';
import sound from '../audio/web-audio.mjs';

const garageModule = (() => {
  'use strict';

  const { ROLES, SKILLS } = engine;
  const byId = id => document.getElementById(id);
  const roleIds = Object.keys(ROLES);
  const skillIcons = {
    dash: 8, shield: 9, blast: 10, frost: 11, repair: 12, volley: 13,
    timeRewind: 3, mirror: 9, shockwave: 6, rail: 10, overdrive: 1,
    quickload: 12, phase: 8, emp: 4,
  };
  const stats = [
    { name: '耐久', value: r => r.maxHp, unit: 'HP' },
    { name: '移速', value: r => r.speed, unit: 'px/s' },
    { name: '弹仓', value: r => r.magazine.capacity, unit: '发' },
    { name: '首发补弹', cardName: '首填', tipName: '停火后补回首发子弹所需时间', value: r => r.magazine.delay, unit: 's', lower: true },
    { name: '补弹间隔', cardName: '续填', tipName: '后续子弹的恢复间隔', value: r => r.magazine.interval, unit: 's', lower: true },
    { name: '弹速', value: r => r.bulletSpeed, unit: 'px/s' },
    { name: '射速', value: r => +(1 / r.fireInterval).toFixed(2), unit: '发/s' },
    { name: '单发伤害', cardName: '伤害', tipName: '单发炮弹伤害', value: r => r.damage, unit: 'HP' },
  ];

  function tankSprite(id) {
    const icon = document.createElement('i');
    icon.className = 'tank-sprite';
    icon.style.setProperty('--unit-index', roleIds.indexOf(id));
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  function create(onChange) {
    const garage = document.querySelector('.role-picker');
    const hangar = document.querySelector('.hangar');
    const compare = byId('compare-dialog');
    const table = byId('stats-table');
    const dialog = byId('skill-dialog');
    const selectedStats = byId('selected-stats');
    const slots = [byId('slot-e'), byId('slot-q'), byId('slot-r')];
    const slotKeys = slots.map(slot => slot.querySelector('kbd').textContent);
    const recommend = byId('recommend-button');
    const carousel = document.querySelector('.showcase');
    const prevButton = byId('tank-prev');
    const nextButton = byId('tank-next');
    const tooltipBox = document.createElement('div');
    tooltipBox.className = 'tank-stat-tooltip';
    tooltipBox.id = 'tank-stat-tooltip';
    tooltipBox.setAttribute('role', 'tooltip');
    tooltipBox.hidden = true;
    document.body.append(tooltipBox);
    // An explicit selection overrides the suggested pair across tank changes and retries.
    let customSkills;
    let editingSlot;

    let activeSkillIds = [];
    let wheelDelta = 0;
    let wheelTimer;
    let shownRoleIndex;
    let repositionTimer;
    const role = () => garage.querySelector(':checked').value;
    const selectedSkills = () => {
      const signature = ROLES[role()].signatureSkill.id;
      if (customSkills) return [signature, ...customSkills.slice(1)];
      return [
        signature,
        ...(activeSkillIds.length === 3 && activeSkillIds[0] === signature
          ? activeSkillIds.slice(1)
          : [ROLES[role()].skills[1]?.id || 'mirror', 'mirror']),
      ];
    };
    const notify = () => {
      sound.play('select');
      onChange();
    };

    const best = stats.map(stat => {
      const values = Object.values(ROLES).map(stat.value);
      const heading = document.createElement('th');
      heading.scope = 'col';
      heading.textContent = stat.name;
      table.tHead.rows[0].append(heading);
      return stat.lower ? Math.min(...values) : Math.max(...values);
    });

    const statCells = stats.map(stat => {
      const values = Object.values(ROLES).map(stat.value);
      const minimum = Math.min(...values);
      const maximum = Math.max(...values);
      const cell = document.createElement('div');
      cell.className = 'selected-stat';
      cell.tabIndex = 0;
      cell.setAttribute('role', 'meter');
      cell.setAttribute('aria-valuemin', minimum);
      cell.setAttribute('aria-valuemax', maximum);
      cell.setAttribute('aria-valuenow', minimum);
      cell.setAttribute('aria-describedby', 'tank-stat-tooltip');

      const label = document.createElement('span');
      label.className = 'selected-stat-label';
      label.textContent = stat.name;
      const valueLabel = document.createElement('strong');
      valueLabel.className = 'selected-stat-value';
      const track = document.createElement('i');
      track.className = 'selected-stat-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('i');
      fill.className = 'selected-stat-fill';
      track.append(fill);
      cell.append(label, valueLabel, track);

      const showTooltip = () => {
        tooltipBox.textContent = cell.getAttribute('aria-label');
        tooltipBox.hidden = false;
        const box = cell.getBoundingClientRect();
        const left = Math.min(innerWidth - tooltipBox.offsetWidth - 10, Math.max(10, box.left + box.width / 2 - tooltipBox.offsetWidth / 2));
        tooltipBox.style.left = left + 'px';
        tooltipBox.style.top = Math.max(8, box.top - tooltipBox.offsetHeight - 7) + 'px';
      };
      cell.addEventListener('mouseenter', showTooltip);
      cell.addEventListener('focus', showTooltip);
      cell.addEventListener('mouseleave', () => { tooltipBox.hidden = true; });
      cell.addEventListener('blur', () => { tooltipBox.hidden = true; });
      selectedStats.append(cell);
      return { cell, fill, maximum, minimum, stat, valueLabel };
    });

    for (const id of roleIds) {
      const spec = ROLES[id];
      const label = document.createElement('label');
      label.className = 'role-choice';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'role';
      input.value = id;
      input.checked = id === 'warrior';
      label.append(input, spec.name);
      garage.append(label);

      const art = document.createElement('button');
      art.type = 'button';
      art.className = 'machine';
      art.dataset.model = id;
      art.addEventListener('click', () => selectRole(roleIds.indexOf(id)));
      const picture = new Image();
      picture.src = id + '.png';
      picture.alt = '';
      const mythicName = document.createElement('span');
      mythicName.className = 'machine-name';
      mythicName.textContent = spec.mythicName;
      mythicName.setAttribute('aria-hidden', 'true');
      art.append(picture, mythicName);
      hangar.append(art);

      const row = table.tBodies[0].insertRow();
      row.dataset.model = id;
      row.style.setProperty('--tone', roleColor(id));
      const heading = document.createElement('th');
      heading.scope = 'row';
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.append(tankSprite(id), spec.name);
      choose.addEventListener('click', () => {
        compare.close();
        selectRole(roleIds.indexOf(id));
      });
      heading.append(choose);
      row.append(heading);
      stats.forEach((stat, i) => {
        const cell = row.insertCell();
        const value = stat.value(spec);
        cell.textContent = value + (stat.unit || '');
        if (value === best[i]) cell.className = 'best';
      });
    }

    function openSkills(index) {
      editingSlot = index;
      const ids = selectedSkills();
      if (index === 0) return;
    byId('skill-title').textContent = index === 0 ? '本命技能 · ' + ROLES[role()].signatureSkill.name : '选择 ' + slotKeys[index] + ' 技能';
      for (const button of byId('skill-options').children) {
        const where = ids.indexOf(button.dataset.ability);
        const selected = where === index;
        button.disabled = index === 0 || button.dataset.ability === ids[0];
        button.setAttribute('aria-pressed', selected);
        button.querySelector('em').textContent = selected ? '已装备' : where > 0 ? '与 ' + slotKeys[where] + ' 交换' : '';
      }
      dialog.showModal();
      (dialog.querySelector('[aria-pressed=true]:not(:disabled)') || dialog.querySelector('button:not(:disabled)')).focus();
    }

    for (const skill of Object.values(SKILLS)) {
      const option = document.createElement('button');
      option.type = 'button';
      option.dataset.ability = skill.id;
      option.style.setProperty('--tile', skillIcons[skill.id] ?? 8);
      option.innerHTML = '<i class="icon" aria-hidden="true"></i><strong></strong><em></em><span></span><small></small>';
      option.querySelector('strong').textContent = skill.name;
      option.querySelector('span').textContent = skill.description;
      option.querySelector('small').textContent = '冷却 ' + skill.cooldown + ' 秒';
      option.addEventListener('click', () => {
      const next = [...selectedSkills()];
        if (editingSlot === 0) return;
      const other = next.indexOf(skill.id);
        if (other >= 1 && other !== editingSlot) next[other] = next[editingSlot];
        next[editingSlot] = skill.id;
        customSkills = next;
        activeSkillIds = next;
        dialog.close();
        notify();
      });
      byId('skill-options').append(option);
    }

    function selectRole(index, announce = true) {
      const normalized = (index + roleIds.length) % roleIds.length;
      if (role() === roleIds[normalized]) return;
      const input = garage.querySelector(`input[value="${roleIds[normalized]}"]`);
      input.checked = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      if (announce) byId('tank-carousel-hint').textContent = `${ROLES[roleIds[normalized]].mythicName} · ${normalized + 1} / ${roleIds.length} · ← → 切换`;
    }

    function selectedIndex() {
      return roleIds.indexOf(role());
    }

    function positionHangar(index) {
      for (const [artIndex, art] of [...hangar.children].entries()) {
        const offset = (artIndex - index + roleIds.length) % roleIds.length;
        const lane = offset > roleIds.length / 2 ? offset - roleIds.length : offset;
        const spec = ROLES[roleIds[artIndex]];
        const visible = Math.abs(lane) <= 1;
        art.hidden = false;
        art.dataset.lane = lane;
        art.style.setProperty('--lane-x', 50 + lane * 35 + '%');
        art.classList.toggle('is-active', lane === 0);
        art.setAttribute('aria-hidden', String(!visible));
        art.setAttribute('aria-pressed', String(lane === 0));
        art.setAttribute('aria-label', (lane === 0 ? '当前坦克 ' : '选择 ') + spec.mythicName + '，' + spec.name + '型');
        art.tabIndex = visible ? 0 : -1;
      }
    }

    function updateHangar(index) {
      window.clearTimeout(repositionTimer);
      const distance = shownRoleIndex === undefined
        ? 0
        : Math.min((index - shownRoleIndex + roleIds.length) % roleIds.length,
          (shownRoleIndex - index + roleIds.length) % roleIds.length);
      if (shownRoleIndex === undefined || distance <= 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        hangar.classList.remove('is-repositioning');
        positionHangar(index);
        shownRoleIndex = index;
        return;
      }

      hangar.classList.add('is-repositioning');
      repositionTimer = window.setTimeout(() => {
        positionHangar(index);
        shownRoleIndex = index;
        requestAnimationFrame(() => hangar.classList.remove('is-repositioning'));
      }, 180);
    }

    prevButton.addEventListener('click', () => selectRole(selectedIndex() - 1));
    nextButton.addEventListener('click', () => selectRole(selectedIndex() + 1));
    carousel.addEventListener('wheel', event => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(delta) < 18) return;
      event.preventDefault();
      wheelDelta += delta;
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        selectRole(selectedIndex() + (wheelDelta > 0 ? 1 : -1));
        wheelDelta = 0;
      }, 110);
    }, { passive: false });
    garage.addEventListener('change', notify);
    slots.forEach((slot, index) => slot.addEventListener('click', () => openSkills(index)));
    recommend.addEventListener('click', () => {
      customSkills = undefined;
      activeSkillIds = [];
      notify();
    });
    byId('compare-button').addEventListener('click', () => compare.showModal());

    function display(player, ally) {
      const id = player.role;
      const spec = ROLES[id];
      if (!customSkills && (activeSkillIds[0] !== spec.signatureSkill.id || activeSkillIds.length !== 3)) {
        activeSkillIds = [spec.signatureSkill.id, spec.skills[1]?.id || 'mirror', 'mirror'];
        activeSkillIds = activeSkillIds.filter((skill, index, all) => index === 0 || all.indexOf(skill) === index);
        while (activeSkillIds.length < 3) activeSkillIds.push(Object.keys(SKILLS).find(skill => !activeSkillIds.includes(skill)));
      }
      document.body.dataset.role = id;
      document.body.style.setProperty('--pilot', roleColor(id));
      document.body.style.setProperty('--partner', roleColor(ally.role));
      for (const tank of [player, ally]) {
        const icon = document.querySelector('.' + tank.team + '-unit .tank-sprite');
        icon.style.setProperty('--unit-index', roleIds.indexOf(tank.role));
      }
      const selectedIndex = roleIds.indexOf(id);
      updateHangar(selectedIndex);
      byId('tank-carousel-hint').textContent = `${spec.mythicName} · ${roleIds.indexOf(id) + 1} / ${roleIds.length} · ← → 切换`;
      for (const row of table.tBodies[0].rows) {
        row.querySelector('button').setAttribute('aria-pressed', row.dataset.model === id);
      }
      byId('role-name').textContent = spec.name;
      for (const { cell, fill, maximum, minimum, stat, valueLabel } of statCells) {
        const value = stat.value(spec);
        const exact = Number.isInteger(value) ? String(value) : value.toFixed(2);
        const ratio = minimum === maximum
          ? 1
          : stat.lower
            ? (maximum - value) / (maximum - minimum)
            : (value - minimum) / (maximum - minimum);
        const tooltip = (stat.tipName || stat.name) + '：' + exact + ' ' + stat.unit;
        cell.setAttribute('aria-label', tooltip);
        cell.setAttribute('aria-valuenow', value);
        cell.title = tooltip;
        valueLabel.textContent = exact + ' ' + stat.unit;
        fill.style.setProperty('--fill', Math.round(ratio * 100) + '%');
      }
      recommend.disabled = !customSkills;
      recommend.textContent = customSkills ? '使用推荐' : '推荐技能';
      player.skills.forEach((skill, i) => {
        const tile = skillIcons[skill.id];
        document.body.style.setProperty(i === 0 ? '--first' : i === 1 ? '--second' : '--third', tile);
        slots[i].style.setProperty('--tile', tile);
        slots[i].querySelector('strong').textContent = skill.name;
        slots[i].setAttribute('aria-label', (i === 0 ? '坦克本命技能 ' : '更换 ' + slotKeys[i] + ' 技能，当前为') + skill.name);
        slots[i].disabled = i === 0;
        slots[i].title = skill.description + ' 冷却 ' + skill.cooldown + ' 秒';
      });
    }

    function restore(options = {}) {
      const input = typeof options.selectedRole === 'string'
        ? garage.querySelector(`input[value="${options.selectedRole}"]`)
        : null;
      if (input) input.checked = true;
      customSkills = undefined;
      activeSkillIds = [];
      const savedSkills = Array.isArray(options.selectedSkills) ? options.selectedSkills : [];
      const signature = ROLES[role()].signatureSkill.id;
      if (savedSkills.length === 3 && savedSkills[0] === signature && savedSkills.every(id => Object.hasOwn(SKILLS, id))) {
        customSkills = [...savedSkills];
        activeSkillIds = [...savedSkills];
      }
    }

    return { options: () => ({ role: role(), skills: selectedSkills() }), display, restore };
  }

  return { create };
})();

export const { create } = garageModule;
if (typeof window === 'object') window.TankGarage = garageModule;
export default garageModule;
