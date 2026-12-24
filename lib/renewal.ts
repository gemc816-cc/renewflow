export type Cycle = { unit: 'month' | 'day'; interval: number };
export type Anchor = { day: number; endOfMonth: boolean };
const pad = (n:number) => String(n).padStart(2,'0');
function makeDate(y:number,m:number,d:number) {
  const date=new Date(0); date.setUTCFullYear(y,m-1,d); date.setUTCHours(0,0,0,0); return date;
}
function format(d:Date) {return `${String(d.getUTCFullYear()).padStart(4,'0')}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`;}
export function parseDate(value:string):Date {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw Error('Invalid date');
  const [y,m,d]=value.split('-').map(Number);
  const date=makeDate(y,m,d);
  if(y<1 || format(date)!==value) throw Error('Invalid date');
  return date;
}
export function anchorFor(value:string, endOfMonth=false):Anchor {
  const date=parseDate(value);
  return {day:date.getUTCDate(),endOfMonth};
}
export function nextRenewal(current:string,cycle:Cycle,anchor:Anchor=anchorFor(current)):string {
  const d=parseDate(current);
  if(!Number.isInteger(cycle.interval)||cycle.interval<1||cycle.interval>3650) throw Error('Invalid interval');
  if(!Number.isInteger(anchor.day)||anchor.day<1||anchor.day>31) throw Error('Invalid anchor');
  if(cycle.unit==='day'){d.setUTCDate(d.getUTCDate()+cycle.interval);return format(d);}
  if(cycle.unit!=='month'||![1,3,6,12].includes(cycle.interval)) throw Error('Invalid cycle');
  const target=makeDate(d.getUTCFullYear(),d.getUTCMonth()+1+cycle.interval,1);
  const last=makeDate(target.getUTCFullYear(),target.getUTCMonth()+2,0).getUTCDate();
  target.setUTCDate(anchor.endOfMonth?last:Math.min(anchor.day,last));
  return format(target);
}
export function reminderDates(renewal:string):{offset:0|1;date:string}[]{
  const d=parseDate(renewal);d.setUTCDate(d.getUTCDate()-1);
  return [{offset:1,date:format(d)},{offset:0,date:renewal}];
}
