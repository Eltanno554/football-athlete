const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function app() {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const storage = new Map();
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
