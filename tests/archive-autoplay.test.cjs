const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create,next}=require('../assets/archive-autoplay.js');

test('the album reel wraps but the work reel stops, including empty and single-item reels',()=>{
  assert.equal(next(0,6,true),1);
  assert.equal(next(5,6,true),0);
  assert.equal(next(12,14,false),13);
  assert.equal(next(13,14,false),null);
  assert.equal(next(0,1,true),null);
  assert.equal(next(0,0,false),null);
});

test('manual input and navigation restart the full delay without accumulating advances',()=>{
  let allowed=true,busy=false,timer=null,count=0,delay=2000;
  const player=create({delay:()=>delay,allowed:()=>allowed,busy:()=>busy,
    advance:()=>++count<2,schedule:(fn,ms)=>{assert.equal(timer,null);timer={fn,ms};return timer;},
    cancel:id=>{assert.equal(id,timer);timer=null;}});
  const fire=()=>{const {fn}=timer;timer=null;fn();};
  player.restart();
  assert.equal(timer.ms,2000);
  allowed=false; player.restart();
  assert.equal(timer,null); assert.equal(count,0);
  delay=5000; allowed=true; player.restart();player.restart();
  assert.equal(timer.ms,5000);
  busy=true;fire();assert.equal(count,0);assert.equal(timer.ms,100);
  busy=false;fire();assert.equal(count,1);assert.equal(timer.ms,5000);
  fire();assert.equal(count,2);assert.equal(timer,null);
  player.restart();allowed=false;fire();assert.equal(count,2);assert.equal(timer,null);
});
