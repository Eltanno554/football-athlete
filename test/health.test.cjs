const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function app(initialData) {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const storage = new Map();
  if (initialData) storage.set('footballAthlete.v1', JSON.stringify(initialData));
  const weekdays = Array.from({ length: 7 }, (_, index) => ({ value: String(index), checked: false }));
  const canvas = {
    clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillText() {}, arc() {}, fill() {}
  };
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, {
        value: '', textContent: '', innerHTML: '', classList: { toggle() {} },
        width: 600, height: 220, getContext: () => canvas
      });
      return elements.get(id);
    },
    querySelectorAll: selector => selector === '#plan .weekday-list input' ? weekdays : []
  };
  const context = vm.createContext({
    document, navigator: {}, location: { protocol: 'file:' }, window: { scrollTo() {} },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    structuredClone, TextDecoder, File, Blob, URL, console, alert() {}, confirm: () => true,
    setTimeout, clearTimeout, performance
  });
  context.FileReader = class {
    async readAsText(file) {
      try { this.result = await file.text(); this.onload(); }
      catch (error) { if (this.onerror) this.onerror(error); }
    }
  };
  vm.runInContext(script, context);
  return {
    context,
    run: code => vm.runInContext(code, context),
    element: id => document.getElementById(id),
    weekdays,
    data: () => JSON.parse(storage.get('footballAthlete.v1'))
  };
}

test('imports chunk-split Health XML, workout statistics, and estimates kcal', async () => {
  const a = app();
  const day = a.run('today()');
  const header = '<?xml version="1.0"?><!DOCTYPE HealthData [<!ELEMENT HealthData ANY>]><HealthData>';
  const xml = `${header}${' '.repeat(1048576 - header.length - 4)}`
    + `<Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" value="200" startDate="${day} 08:00:00 +0000"/>`
    + `<Record type="HKQuantityTypeIdentifierActiveEnergyBurned" unit="kcal" value="150" startDate="${day} 09:00:00 +0000"/>`
    + `<Workout workoutActivityType="HKWorkoutActivityTypeSoccer" duration="60" durationUnit="min" startDate="${day} 10:00:00 +0000"><WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" sum="418.4" unit="kJ"/></Workout>`
    + `<Workout workoutActivityType="HKWorkoutActivityTypeSoccer" duration="60" durationUnit="min" startDate="${day} 15:00:00 +0000"><WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" sum="200" unit="kcal"/></Workout></HealthData>`;
  a.context.testFile = new File([xml], 'export.xml');
  await a.run('importHealthXml({target:{files:[testFile],value:"export.xml"}})');
  let health = a.data().health;
  assert.ok(Math.abs(health.weightKg - 90.718) < 0.01);
  assert.equal(health.activeEnergy[0].kcal, 150);
  assert.equal(health.workouts.length, 2);
  assert.ok(Math.abs(health.workouts[1].kcal - 100) < 0.01);
  await a.run('importHealthXml({target:{files:[testFile],value:"export.xml"}})');
  health = a.data().health;
  assert.equal(health.workouts.length, 2);
  assert.equal(health.activeEnergy[0].kcal, 150);
  a.element('sessionDuration').value = '40';
  a.element('sessionRpe').value = '6';
  a.run('saveSession()');
  assert.equal(a.data().sessions[0].kcalEstimate, 225);
});

test('rejects invalid files without replacing Health data and does not use a future weight', async () => {
  const a = app();
  const day = a.run('today()');
  a.context.testFile = new File([
    `<HealthData><Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="80" startDate="${day} 08:00:00 +0000"/></HealthData>`
  ], 'export.xml');
  await a.run('importHealthXml({target:{files:[testFile],value:"export.xml"}})');
  const before = a.data().health;
  a.context.testFile = new File(['<HealthData>'], 'export.xml');
  await a.run('importHealthXml({target:{files:[testFile],value:"export.xml"}})');
  assert.deepEqual(a.data().health, before);
  assert.match(a.element('healthImportStatus').textContent, /fehlgeschlagen/);
  a.element('sessionDate').value = '2000-01-01';
  a.element('sessionDuration').value = '40';
  a.element('sessionRpe').value = '6';
  a.run('saveSession()');
  assert.equal(a.data().sessions[0].kcalEstimate, null);
});

test('preserves the prior Health data when device storage is full', async () => {
  const a = app();
  const day = a.run('today()');
  a.context.testFile = new File([
    `<HealthData><Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="80" startDate="${day} 08:00:00 +0000"/></HealthData>`
  ], 'export.xml');
  await a.run('importHealthXml({target:{files:[testFile],value:"export.xml"}})');
  a.context.testFile = new File([
    `<HealthData><Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="90" startDate="${day} 09:00:00 +0000"/></HealthData>`
  ], 'export.xml');
  a.run('localStorage.setItem = () => { throw new Error("storage full") }');
  await a.run('importHealthXml({target:{files:[testFile],value:"export.xml"}})');
  assert.equal(a.run('db.health.weightKg'), 80);
  assert.equal(a.data().health.weightKg, 80);
  assert.match(a.element('healthImportStatus').textContent, /Speicherung fehlgeschlagen/);
});

test('native sync keeps previously imported data when HealthKit returns no readable samples', async () => {
  const a = app();
  const day = a.run('today()');
  a.context.testFile = new File([
    `<HealthData><Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="80" startDate="${day} 08:00:00 +0000"/></HealthData>`
  ], 'export.xml');
  await a.run('importHealthXml({target:{files:[testFile],value:"export.xml"}})');
  a.run('receiveNativeHealth({health:{weightKg:null,weightDate:null,weightTimestamp:null,activeEnergy:[],workouts:[],importedAt:today()}})');
  assert.equal(a.data().health.weightKg, 80);
  assert.match(a.element('healthImportStatus').textContent, /nicht erteilten Leserechten/);
});

test('check-in scale labels follow the chosen values', () => {
  const a = app();
  a.run("updateReadinessScale('Sleep', '1'); updateReadinessScale('Sore', '5')");
  assert.equal(a.element('vSleep').textContent, '1');
  assert.equal(a.element('dSleep').textContent, 'sehr schlecht');
  assert.equal(a.element('dSore').textContent, 'sehr stark');
});

test('check-in stores optional measurements separately from subjective score', () => {
  const a = app();
  for (const [id, value] of Object.entries({ rSleep: '3', rEnergy: '3', rSore: '2', rStress: '2', rSleepHours: '7.5', rRestPulse: '60' })) a.element(id).value = value;
  a.run('saveReadiness()');
  const checkin = a.data().readiness[0];
  assert.equal(checkin.sleepHours, 7.5);
  assert.equal(checkin.restPulse, 60);
  assert.equal(checkin.score, 70);
  a.element('rRestPulse').value = '999';
  a.run('saveReadiness()');
  assert.equal(a.data().readiness.length, 1);
});

test('weekly plans persist test appointments without training and retain previous weeks', () => {
  const a = app();
  const week = a.run("weekMonday(today())");
  a.element('plannedTestDate').value = week;
  a.element('plannedTestType').value = 'sprint';
  a.run('addPlannedTest(); addPlannedTest(); generatePlan()');
  assert.deepEqual(a.data().plans[0].plannedTests, [{ date: week, type: 'sprint' }]);
  assert.equal(a.data().plans[0].sessions.length, 0);
  assert.match(a.element('planResult').innerHTML, /10 m \/ 30 m Sprint/);
  a.element('planWeek').value = a.run(`dateAfter('${week}',7)`);
  a.run('renderPlanEditor()');
  assert.match(a.element('testDraft').innerHTML, /Keine Tests/);
  a.weekdays[1].checked = true;
  a.run('generatePlan()');
  assert.equal(a.data().plans.length, 2);
  a.element('planWeek').value = week;
  a.run('renderPlanEditor()');
  assert.match(a.element('testDraft').innerHTML, /10 m \/ 30 m Sprint/);
  a.run('removePlannedTest(0)');
  a.weekdays[2].checked = true;
  a.run('generatePlan()');
  assert.equal(a.data().plans[0].plannedTests.length, 0);
});

test('warns when endurance and sprint tests share a day', () => {
  const a = app();
  a.element('plannedTestDate').value = a.run('today()');
  a.element('plannedTestType').value = 'sprint';
  a.run('addPlannedTest()');
  a.element('plannedTestType').value = 'run';
  a.run('addPlannedTest(); generatePlan()');
  assert.match(a.element('planResult').innerHTML, /getrennte Tage/);
});

test('measurement comparison uses at least three distinct prior days', () => {
  const a = app();
  a.run(`db.readiness = [
    { date: dateAfter(today(), -3), restPulse: 60 },
    { date: dateAfter(today(), -2), restPulse: 62 },
    { date: dateAfter(today(), -1), restPulse: 64 },
    { date: dateAfter(today(), -1), restPulse: 66 },
    { date: today(), restPulse: 70 }
  ]; renderMeasurementTrend()`);
  assert.match(a.element('measurementTrend').innerHTML, /Ø vorherige 7 Tage: 62.7 \/min \(3 Tage\)/);
});

test('uses the higher moderate baseline without results and keeps check-in safeguards', () => {
  const a = app();
  assert.equal(a.run('planContext().mode'), 'standard');
  assert.ok(a.run("planTemplates('standard')[0].duration > planTemplates('reduced')[0].duration"));
  const standard = a.run("planTemplates('standard')");
  assert.equal(standard[0].duration, 35);
  assert.match(standard[0].details.join(' '), /5 × 10 m/);
  assert.equal(standard[1].duration, 40);
  assert.match(standard[1].details.join(' '), /3 × 10 Kniebeugen/);
  assert.match(standard[1].details.join(' '), /3 × 8 Rückwärts-Ausfallschritte/);
  assert.equal(standard[2].duration, 35);
  assert.match(standard[2].details.join(' '), /20 Minuten Ballführung/);
  assert.equal(a.run("planTemplates('reduced')[0].duration"), 25);
  assert.equal(a.run("planTemplates('recovery')[0].duration"), 20);
  for (const [score, pain, mode] of [[85, true, 'pause'], [30, false, 'recovery'], [60, false, 'reduced'], [80, false, 'standard']]) {
    a.run(`db.readiness = [{date:today(),score:${score},pain:${pain}}]`);
    assert.equal(a.run('planContext().mode'), mode);
  }
});

test('imports additional sessions across weeks, preserves them on regeneration and escapes text', async () => {
  const a = app();
  const week = a.run('weekMonday(today())');
  const otherWeek = a.run(`dateAfter('${week}',7)`);
  const input = {
    version: 1,
    exercises: [{ id: 'pass', name: '<img src=x>', description: 'Sicher & kontrolliert' }],
    sessions: [
      { id: 'one', date: week, title: '<script>bad</script>', duration: 30, rpe: 5, exerciseIds: ['pass'] },
      { id: 'two', date: otherWeek, title: 'Technik', duration: 20, rpe: 3, exerciseIds: ['pass'] }
    ]
  };
  a.context.testFile = new File([JSON.stringify(input)], 'own.json');
  await a.run('importCustomFile({target:{files:[testFile],value:"own.json"}})');
  await a.run('importCustomFile({target:{files:[testFile],value:"own.json"}})');
  assert.equal(a.data().customSessions.length, 2);
  assert.match(a.element('planResult').innerHTML, /&lt;script&gt;bad&lt;\/script&gt;/);
  assert.doesNotMatch(a.element('customExercises').innerHTML, /<img/);
  assert.match(a.element('planResult').innerHTML, /nicht automatisch an Tagesform/);
  a.weekdays[0].checked = true;
  a.element('plannedTestDate').value = week;
  a.element('plannedTestType').value = 'sprint';
  a.run('addPlannedTest(); generatePlan(); generatePlan()');
  assert.equal(a.data().customSessions.length, 2);
  assert.match(a.element('planResult').innerHTML, /Mehrere Einheiten/);
  assert.match(a.element('planResult').innerHTML, /Ein Test und ein Training/);
  a.element('planWeek').value = otherWeek;
  a.run('renderPlanEditor()');
  assert.match(a.element('planResult').innerHTML, /Technik/);
  a.run('removeCustomSession(1)');
  assert.equal(a.data().customSessions.length, 1);
});

test('rejects invalid imports and preserves data when storage fails', async () => {
  const a = app();
  const valid = { version: 1, exercises: [{ id: 'x', name: 'Übung', description: 'Anleitung' }], sessions: [] };
  a.context.testFile = new File([JSON.stringify(valid)], 'own.json');
  await a.run('importCustomFile({target:{files:[testFile]}})');
  const before = a.data();
  for (const invalid of [
    { version: 1, exercises: [], sessions: [{ id: 's', date: '2024-02-30', title: 'Test', duration: 10, rpe: 3, exerciseIds: ['x'] }] },
    { version: 1, exercises: [], sessions: [{ id: 's', date: '2024-02-29', title: 'Test', duration: 10, rpe: 3, exerciseIds: ['missing'] }] },
    { version: 1, exercises: [{ id: 'x', name: 'Geändert', description: 'Anleitung' }], sessions: [] }
  ]) {
    a.context.testFile = new File([JSON.stringify(invalid)], 'bad.json');
    await a.run('importCustomFile({target:{files:[testFile]}})');
    assert.deepEqual(a.data(), before);
    assert.match(a.element('customImportStatus').textContent, /fehlgeschlagen/);
  }
  a.context.testFile = new File([JSON.stringify({ version: 1, exercises: [{ id: 'y', name: 'Neu', description: 'Anleitung' }], sessions: [] })], 'own.json');
  a.run('localStorage.setItem = () => { throw new Error("storage full") }');
  await a.run('importCustomFile({target:{files:[testFile]}})');
  assert.equal(a.run('db.customExercises.length'), 1);
  assert.deepEqual(a.data(), before);
});

test('backup import restores custom data and accepts older backups', async () => {
  const a = app();
  const backup = { tests: [], sessions: [], readiness: [], customExercises: [{ id: 'x', name: 'Übung', description: 'Anleitung' }], customSessions: [{ id: 's', date: '2024-02-29', title: 'Einheit', duration: 20, rpe: 4, exerciseIds: ['x'], completed: true }] };
  async function restore(data) {
    a.context.testFile = new File([JSON.stringify(data)], 'backup.json');
    a.run('importData({target:{files:[testFile]}})');
    await new Promise(resolve => setImmediate(resolve));
  }
  await restore(backup);
  assert.equal(a.data().customSessions.length, 1);
  assert.equal(a.data().customSessions[0].completed, true);
  await restore({ tests: [], sessions: [], readiness: [] });
  assert.equal(a.data().customSessions.length, 0);
  await restore({ ...backup, customExercises: [] });
  assert.equal(a.data().customSessions.length, 0);
});

test('completed plan sessions survive reload, week changes and plan regeneration', () => {
  const a = app();
  const week = a.run('weekMonday(today())');
  a.weekdays[0].checked = true;
  a.run('generatePlan(); setSessionCompleted("plan",0,true)');
  const completed = a.data().plans[0].sessions[0];
  assert.equal(completed.completed, true);
  assert.equal(a.data().sessions.length, 0);
  const restored = app(a.data());
  assert.match(restored.element('planResult').innerHTML, /type="checkbox" checked/);
  restored.element('planWeek').value = restored.run(`dateAfter('${week}',7)`);
  restored.run('renderPlanEditor()');
  restored.element('planWeek').value = week;
  restored.run('renderPlanEditor()');
  restored.run('db.readiness.push({date:today(),score:20,pain:false}); generatePlan()');
  assert.deepEqual(restored.data().plans[0].sessions[0], completed);
  restored.weekdays[0].checked = false;
  restored.weekdays[1].checked = true;
  restored.run('generatePlan()');
  assert.deepEqual(restored.data().plans[0].sessions[0], completed);
  restored.run('setSessionCompleted("plan",0,false); generatePlan()');
  assert.equal(restored.data().plans[0].sessions[0].weekday, 1);
});

test('custom session completion survives duplicate imports and backup restore', async () => {
  const a = app();
  const input = { version: 1, exercises: [{ id: 'x', name: 'Übung', description: 'Anleitung' }], sessions: [{ id: 's', date: a.run('today()'), title: 'Technik', duration: 20, rpe: 4, exerciseIds: ['x'] }] };
  a.context.testFile = new File([JSON.stringify(input)], 'own.json');
  await a.run('importCustomFile({target:{files:[testFile]}})');
  a.run('setSessionCompleted("custom",0,true)');
  await a.run('importCustomFile({target:{files:[testFile]}})');
  assert.equal(a.data().customSessions[0].completed, true);
  const restored = app(a.data());
  assert.match(restored.element('planResult').innerHTML, /type="checkbox" checked/);
  restored.run('setSessionCompleted("custom",0,false)');
  assert.equal(restored.data().customSessions[0].completed, false);
});

test('failed storage rolls back the completion status', () => {
  const a = app();
  a.weekdays[0].checked = true;
  a.run('generatePlan(); localStorage.setItem = () => { throw new Error("storage full") }; setSessionCompleted("plan",0,true)');
  assert.equal(a.run('db.plans[0].sessions[0].completed'), undefined);
  assert.equal(a.data().plans[0].sessions[0].completed, undefined);
  assert.doesNotMatch(a.element('planResult').innerHTML, /type="checkbox" checked/);
});

test('logs actual workload, computes kcal from manual weight and updates weekly progress', () => {
  const a = app();
  for (const [id, value] of Object.entries({
    sessionDate: a.run('today()'), sessionType: 'Kraft & Explosivität', sessionDuration: '45',
    sessionRpe: '6', sessionWork: 'Kniebeuge 3×10 @ 20 kg', sessionWeight: '75'
  })) a.element(id).value = value;
  a.run('saveSession()');
  const session = a.data().sessions[0];
  assert.equal(session.load, 270);
  assert.equal(session.weightKgAtLog, 75);
  assert.equal(session.kcalEstimate, 210);
  assert.equal(session.exerciseLog, 'Kniebeuge 3×10 @ 20 kg');
  assert.match(a.element('trainingProgress').innerHTML, /270/);
  assert.match(a.element('sessionHistory').innerHTML, /Kniebeuge 3×10 @ 20 kg/);
});

test('increases volume only after two fully logged, completed and well-tolerated weeks', () => {
  const a = app();
  a.run(`
    const current = weekMonday(today());
    const priorWeeks = [dateAfter(current, -14), dateAfter(current, -7)];
    db.plans = priorWeeks.map(weekStart => ({
      weekStart, days: [dateAfter(weekStart, 0), dateAfter(weekStart, 3)],
      mode: 'standard', progressionLevel: 0,
      readiness: {date:weekStart,score:80,pain:false},
      sessions: [0,3].map(weekday => ({
        weekday, date:dateAfter(weekStart,weekday), completed:true, duration:35, rpe:5,
        title:weekday===3?'Kraft & Stabilität':'Beschleunigung', details:[]
      }))
    }));
    db.sessions = priorWeeks.flatMap(weekStart => [0,3].map(weekday => ({
      planWeekStart:weekStart, planWeekday:weekday, rpe:6, duration:35, load:210,
      exerciseLog:weekday===3?'Kniebeuge 3×10':'5×10 m'
    })));
  `);
  assert.equal(a.run("progressionLevel(weekMonday(today()))"), 1);
  assert.match(a.run("planTemplates('standard',1)[0].details.join(' ')"), /6 × 10 m/);
  assert.match(a.run("planTemplates('standard',1)[1].details.join(' ')"), /3 × 11 Kniebeugen/);
  a.run("db.sessions[1].exerciseLog=''");
  assert.equal(a.run("progressionLevel(weekMonday(today()))"), 0);
  a.run("db.sessions[1].exerciseLog='Kniebeuge 3×10'");
  a.run("db.sessions[0].rpe=8");
  assert.equal(a.run("progressionLevel(weekMonday(today()))"), 0);
  a.run("db.sessions[0].rpe=6; db.plans[1].readiness.score=60");
  assert.equal(a.run("progressionLevel(weekMonday(today()))"), 0);
});

test('plan-linked workout logs mark the session complete and progression requires an actual log', () => {
  const a = app();
  const week = a.run('weekMonday(today())');
  a.run('db.readiness.push({date:today(),score:85,pain:false})');
  a.weekdays[0].checked = true;
  a.weekdays[3].checked = true;
  a.run('generatePlan(); preparePlanSession(0)');
  assert.equal(a.element('sessionDate').value, a.run('dateAfter(weekMonday(today()),0)'));
  a.element('sessionDuration').value = '32';
  a.element('sessionRpe').value = '5';
  a.element('sessionWeight').value = '70';
  a.run('saveSession()');
  const plan = a.data().plans.find(item => item.weekStart === week);
  assert.equal(plan.sessions[0].completed, true);
  assert.equal(a.data().sessions[0].planWeekStart, week);
  assert.equal(a.data().sessions[0].planWeekday, 0);
  assert.equal(a.run(`progressionLevel(dateAfter('${week}',7))`), 0);
  a.run('preparePlanSession(1)');
  a.element('sessionDuration').value = '38';
  a.element('sessionRpe').value = '6';
  a.element('sessionWork').value = 'Kniebeuge 3×10';
  a.run('saveSession()');
  assert.equal(a.run(`progressionLevel(dateAfter('${week}',7))`), 0);
  assert.match(a.element('planResult').innerHTML, /freie Tage ohne geplante Einheit/);
});

test('HealthKit export sends one estimated workout and records native confirmation', () => {
  const a = app();
  a.element('sessionDate').value = a.run('today()');
  a.element('sessionDuration').value = '40';
  a.element('sessionRpe').value = '6';
  a.element('sessionWeight').value = '80';
  a.run('saveSession()');
  a.run(`window.webkit={messageHandlers:{health:{postMessage(payload){window.lastHealthPayload=payload}}}}`);
  a.run('exportSessionToHealth(0)');
  const payload = a.run('window.lastHealthPayload');
  assert.equal(payload.action, 'saveWorkout');
  assert.equal(payload.kcalEstimate, '199');
  assert.equal(payload.durationMin, '40');
  assert.ok(payload.startedAt);
  assert.ok(payload.sessionId);
  a.run('receiveHealthWorkoutExport({sessionId:db.sessions[0].id})');
  assert.ok(a.data().sessions[0].healthExportedAt);
  assert.match(a.element('sessionHistory').innerHTML, /In Apple Health gespeichert/);
  a.run('exportSessionToHealth(0)');
  assert.equal(a.run('window.lastHealthPayload.sessionId'), payload.sessionId);
});

test('progress summary compares like-for-like tests and displays logged weekly load', () => {
  const a = app();
  a.run(`db.tests = [
    {date:dateAfter(today(),-14),s10:2.1,s30:4.3,left:3.1,right:3.2,run:1500},
    {date:dateAfter(today(),-1),s10:2.0,s30:4.4,left:3.0,right:3.3,run:1550}
  ];
  db.sessions = [{date:today(),duration:40,rpe:6,load:240}];
  renderTrainingProgress()`);
  assert.match(a.element('trainingProgress').innerHTML, /10 m Sprint: 2\.10 → 2\.00 s \(besser\)/);
  assert.match(a.element('trainingProgress').innerHTML, /30 m Sprint: 4\.30 → 4\.40 s \(schlechter\)/);
  assert.match(a.element('trainingProgress').innerHTML, /6-Minuten-Lauf: 1500 → 1550 m \(besser\)/);
  assert.match(a.element('trainingProgress').innerHTML, /240/);
  assert.match(a.element('trainingProgress').innerHTML, /Tage ohne Protokoll/);
});
