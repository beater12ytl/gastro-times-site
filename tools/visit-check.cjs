'use strict';
const assert=require('node:assert/strict');
const visit=require('../js/venue-info.js');
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
function checkWindows(id,rows){
  assert(Array.isArray(rows)&&rows.length,id);
  const intervals=[];
  for(const entry of rows){
    assert.match(entry,/^[1-7](?:-[1-7])? (?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/,id);
    const [range,times]=entry.split(' ');
    const [first,last=first]=range.split('-').map(Number);
    const [opens,closes]=times.split('-').map(minutes);
    assert(first<=last && opens!==closes,id+' invalid interval '+entry);
    for(let d=first;d<=last;d++){
      const start=1440*(d-1)+opens;
      intervals.push([start,start+(1440+closes-opens)%1440]);
    }
  }
  intervals.sort((a,b)=>a[0]-b[0]);
  // Include the Sunday night to Monday morning boundary.
  for(let i=0;i<intervals.length;i++){
    const next=intervals[i+1]?.[0]??intervals[0][0]+10080;
    assert(intervals[i][1]<=next,id+' overlapping hours');
  }
}
function check(places){
  let menus=0,schedules=0,both=0;
  for(const p of places){
    const v=visit.get(p);
    if(!v)continue;
    const id=p.id,ld=visit.schema(id);
    assert.equal(new Date(v.checked).toISOString().slice(0,10),v.checked,id);
    assert(v.sources?.length||v.osm,id+' missing source');
    for(const url of [...v.sources,v.osm,v.menu,v.booking].filter(Boolean)){
      const u=new URL(url);
      assert(u.protocol==='https:'&&!u.username&&!u.password&&!/\/undefined(?:\/|$)/.test(u.pathname),id+' suspect URL');
    }
    if(v.menu){menus++;assert.equal(ld.hasMenu,v.menu,id)}
    if(v.hours){
      checkWindows(id,v.hours);
      assert.equal(ld.openingHoursSpecification.length,v.hours.length,id);
      schedules++;
      if(v.menu)both++;
    }
    if(v.breakfast)checkWindows(id,v.breakfast);
  }
  return {menus,schedules,both,either:menus+schedules-both};
}
module.exports=check;
