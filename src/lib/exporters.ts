/* 관측 기록 내보내기: 엑셀용 CSV, 국제 관측 기록 표준 OpenAstronomyLog 2.1 (XML)
   OAL은 SkySafari·AstroPlanner·Deepsky Log 등 관측 기록 프로그램이 읽는 형식 */
import type { Session, Observation } from './log';
import { RATING_TXT, SEEING_TXT } from './log';
import { TYPE_KO } from './format';
import type { ObjType } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
/** 관측지 현지 시각을 ISO 8601 (+09:00 형식 오프셋 포함)으로 */
export function isoLocal(ms: number, tzMin: number) {
  const d = new Date(ms + tzMin * 60000);
  const sign = tzMin >= 0 ? '+' : '-', a = Math.abs(tzMin);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
const sortObs = (obs: Observation[]) => [...obs].sort((a, b) => a.observedAt - b.observedAt);

/* ---------------- CSV ---------------- */
const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCSV(sessions: Session[], observations: Observation[]) {
  const byId = new Map(sessions.map(s => [s.id, s]));
  const head = ['관측일', '관측지', '위도', '경도', '관측 시각', '천체', '분류', '카탈로그', '보인 정도(1-5)', '보인 정도', '고도(°)', '방위각(°)', '배율', '아이피스(mm)', '필터', '메모',
    '하늘 밝기(측정)', '하늘 밝기(추정)', '시상', '투명도', '맨눈 한계등급', '달 밝기(%)', '망원경'];
  const rows = sortObs(observations).map(o => {
    const s = byId.get(o.sessionId);
    const c = s?.conditions;
    return [s?.date, s?.site.name, s?.site.lat.toFixed(4), s?.site.lon.toFixed(4), s ? isoLocal(o.observedAt, s.site.tzMin).slice(0, 16).replace('T', ' ') : '',
      o.objectName, TYPE_KO[o.objectType], o.objectId, o.rating, RATING_TXT[o.rating], o.altitude?.toFixed(0), o.azimuth?.toFixed(0), o.magnification, o.eyepiece, o.filter, o.description,
      c?.sqmMeasured, c?.sqmEst?.toFixed(2), c?.seeing ? SEEING_TXT[c.seeing] : '', c?.transparency ? SEEING_TXT[c.transparency] : '', c?.nelm, c ? Math.round(c.moonFrac * 100) : '', s?.equipment.label];
  });
  // 엑셀이 한글을 깨뜨리지 않도록 BOM
  return '﻿' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
}

/* ---------------- OpenAstronomyLog 2.1 ---------------- */
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const OAL_TYPE: Record<ObjType, string> = {
  galaxy: 'oal:deepSkyGX', globular: 'oal:deepSkyGC', open: 'oal:deepSkyOC', nebula: 'oal:deepSkyGN', planetary: 'oal:deepSkyPN',
  double: 'oal:deepSkyDS', star: 'oal:deepSkyNA', planet: 'oal:PlanetTargetType', moon: 'oal:MoonTargetType',
};
const isDeepSky = (t: ObjType) => t !== 'planet' && t !== 'moon';
/** 우리 5단계(5가 가장 선명) → OAL 딥스카이 7단계(1이 가장 선명, 7은 못 봄) */
export const oalRating = (r: number) => ({ 5: 1, 4: 2, 3: 3, 2: 5, 1: 7 } as Record<number, number>)[r] ?? 99;
/** 시상: 우리 5가 최상 → OAL(Antoniadi) 1이 최상 */
const oalSeeing = (s?: number) => (s ? 6 - s : undefined);
const FILTER_TYPE: Record<string, string> = { UHC: 'narrow band', OIII: 'O-III', '문 필터': 'neutral', '달 필터': 'neutral', '컬러 필터': 'other' };

export function toOAL(sessions: Session[], observations: Observation[], observerName = 'Starfinder 관측자') {
  const used = sessions.filter(s => observations.some(o => o.sessionId === s.id));
  const sites = new Map<string, Session['site']>();
  const scopes = new Map<string, Session['equipment']>();
  const eps = new Map<number, number>(); // focal → afov
  const filters = new Set<string>();
  const targets = new Map<string, Observation>();
  const siteKey = (s: Session) => `${s.site.name}|${s.site.lat.toFixed(4)}|${s.site.lon.toFixed(4)}`;
  for (const s of used) {
    sites.set(siteKey(s), s.site);
    if (s.equipment.kind !== 'eye') scopes.set(s.equipment.label, s.equipment);
  }
  const sesById = new Map(used.map(s => [s.id, s]));
  for (const o of observations) {
    if (!targets.has(o.objectId)) targets.set(o.objectId, o);
    const s = sesById.get(o.sessionId);
    if (o.eyepiece && s) eps.set(o.eyepiece, s.equipment.afov);
    if (o.filter) filters.add(o.filter);
  }
  const ids = <T,>(keys: Iterable<T>, pre: string) => new Map([...keys].map((k, i) => [k, `${pre}${i + 1}`]));
  const siteId = ids(sites.keys(), 'site_'), scopeId = ids(scopes.keys(), 'scope_'), epId = ids(eps.keys(), 'ep_'), fId = ids(filters, 'filter_');
  const tId = (id: string) => `t_${id.replace(/[^A-Za-z0-9_.-]/g, '_')}`;
  const sId = (id: string) => `s_${id.replace(/[^A-Za-z0-9_.-]/g, '_')}`;

  const L: string[] = [];
  L.push('<?xml version="1.0" encoding="UTF-8"?>');
  L.push('<oal:observations xmlns:oal="http://groups.google.com/group/openastronomylog" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="2.1" xsi:schemaLocation="http://groups.google.com/group/openastronomylog oal21.xsd">');
  L.push(`  <observers><observer id="observer_1"><name>${esc(observerName)}</name><surname>-</surname></observer></observers>`);
  L.push('  <sites>');
  for (const [k, s] of sites) L.push(`    <site id="${siteId.get(k)}"><name>${esc(s.name)}</name><longitude unit="deg">${s.lon.toFixed(5)}</longitude><latitude unit="deg">${s.lat.toFixed(5)}</latitude><timezone>${s.tzMin}</timezone></site>`);
  L.push('  </sites>');
  L.push('  <sessions>');
  for (const s of used) {
    const obs = observations.filter(o => o.sessionId === s.id);
    const end = s.endAt ?? Math.max(s.startAt, ...obs.map(o => o.observedAt));
    const c = s.conditions;
    const weather = [c.cloudAtStart != null ? `구름 ${Math.round(c.cloudAtStart * 100)}%` : '', c.temp != null ? `기온 ${c.temp}°C` : '', c.dew != null ? `이슬점 ${c.dew}°C` : '', c.wind != null ? `바람 ${c.wind} m/s` : '', c.weatherNote ?? ''].filter(Boolean).join(', ');
    L.push(`    <session id="${sId(s.id)}" lang="ko"><begin>${isoLocal(s.startAt, s.site.tzMin)}</begin><end>${isoLocal(end, s.site.tzMin)}</end><site>${siteId.get(siteKey(s))}</site>` +
      `<coObserver>observer_1</coObserver>${weather ? `<weather>${esc(weather)}</weather>` : ''}<equipment>${esc(s.equipment.label)}</equipment>${s.notes ? `<comments>${esc(s.notes)}</comments>` : ''}</session>`);
  }
  L.push('  </sessions>');
  L.push('  <targets>');
  for (const [id, o] of targets) {
    L.push(`    <target id="${tId(id)}" xsi:type="${OAL_TYPE[o.objectType]}"><datasource>Starfinder</datasource><name>${esc(/^(M|NGC|IC|C)\s?\d/.test(id) ? id : o.objectName)}</name>` +
      (o.objectName !== id ? `<alias>${esc(o.objectName)}</alias>` : '') + `</target>`);
  }
  L.push('  </targets>');
  L.push('  <scopes>');
  for (const [k, e] of scopes) L.push(e.kind === 'bino'
    ? `    <scope id="${scopeId.get(k)}" xsi:type="oal:fixedMagnificationOpticsType"><model>${esc(k)}</model><type>B</type><aperture>${e.aperture}</aperture><magnification>7</magnification></scope>`
    : `    <scope id="${scopeId.get(k)}" xsi:type="oal:scopeType"><model>${esc(k)}</model><type>N</type><aperture>${e.aperture}</aperture><focalLength>${e.focal}</focalLength></scope>`);
  L.push('  </scopes>');
  L.push('  <eyepieces>');
  for (const [f, afov] of eps) L.push(`    <eyepiece id="${epId.get(f)}"><model>${f}mm</model><focalLength>${f}</focalLength><apparentFOV unit="deg">${afov}</apparentFOV></eyepiece>`);
  L.push('  </eyepieces>');
  L.push('  <lenses/>');
  L.push('  <filters>');
  for (const f of filters) L.push(`    <filter id="${fId.get(f)}"><model>${esc(f)}</model><type>${FILTER_TYPE[f] ?? 'other'}</type></filter>`);
  L.push('  </filters>');
  L.push('  <imagers/>');
  sortObs(observations).forEach((o, i) => {
    const s = sesById.get(o.sessionId);
    if (!s) return;
    const c = s.conditions;
    const sq = c.sqmMeasured ?? (c.sqmEst != null ? +c.sqmEst.toFixed(2) : undefined);
    const desc = [o.description, `보인 정도: ${RATING_TXT[o.rating]}`, o.altitude != null ? `고도 ${o.altitude.toFixed(0)}°` : ''].filter(Boolean).join(' · ');
    L.push(`  <observation id="obs_${i + 1}"><observer>observer_1</observer><site>${siteId.get(siteKey(s))}</site><session>${sId(s.id)}</session><target>${tId(o.objectId)}</target>` +
      `<begin>${isoLocal(o.observedAt, s.site.tzMin)}</begin>` +
      (c.nelm ? `<faintestStar>${c.nelm}</faintestStar>` : '') +
      (sq ? `<sky-quality unit="mags-per-squarearcsec">${sq}</sky-quality>` : '') +
      (oalSeeing(c.seeing) ? `<seeing>${oalSeeing(c.seeing)}</seeing>` : '') +
      (scopeId.has(s.equipment.label) ? `<scope>${scopeId.get(s.equipment.label)}</scope>` : '') +
      (o.eyepiece ? `<eyepiece>${epId.get(o.eyepiece)}</eyepiece>` : '') +
      (o.filter ? `<filter>${fId.get(o.filter)}</filter>` : '') +
      (o.magnification ? `<magnification>${o.magnification}</magnification>` : '') +
      (isDeepSky(o.objectType)
        ? `<result xsi:type="oal:findingsDeepSkyType" lang="ko"><description>${esc(desc)}</description><rating>${oalRating(o.rating)}</rating></result>`
        : `<result xsi:type="oal:findingsType" lang="ko"><description>${esc(desc)}</description></result>`) +
      `</observation>`);
  });
  L.push('</oal:observations>');
  return L.join('\n');
}
