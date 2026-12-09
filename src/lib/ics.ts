/* 캘린더 파일(.ics): 하늘 소식·볼 목록을 휴대폰/PC 캘린더 일정으로 (서버 없이 파일로 내려받기) */
const pad = (n: number) => String(n).padStart(2, '0');
const utc = (ms: number) => { const d = new Date(ms); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`; };
// RFC 5545: 쉼표·세미콜론·역슬래시·줄바꿈 이스케이프, 75바이트 줄 접기는 대부분의 캘린더가 없어도 읽음
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');

export interface CalEvent { start: number; minutes: number; title: string; desc?: string; place?: string; uid: string; alarmMin?: number }

export function icsText(events: CalEvent[]) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Starfinder//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of events) {
    L.push('BEGIN:VEVENT', `UID:${e.uid}@starfinder`, `DTSTAMP:${utc(Date.now())}`, `DTSTART:${utc(e.start)}`, `DTEND:${utc(e.start + e.minutes * 60000)}`,
      `SUMMARY:${esc(e.title)}`);
    if (e.desc) L.push(`DESCRIPTION:${esc(e.desc)}`);
    if (e.place) L.push(`LOCATION:${esc(e.place)}`);
    if (e.alarmMin) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${e.alarmMin}M`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}

/** .ics 파일 내려받기 (아이폰은 바로 '캘린더에 추가' 화면이 열림) */
export function downloadIcs(name: string, events: CalEvent[]) {
  const blob = new Blob([icsText(events)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `${name}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
