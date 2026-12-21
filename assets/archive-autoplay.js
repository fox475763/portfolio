// One cancellable timeout, never an interval that accumulates steps in the background.
;(function(root){
  function create({delay,allowed,busy,advance,schedule=setTimeout,cancel=clearTimeout}){
    let timer=null;
    function stop(){if(timer!==null){cancel(timer);timer=null}}
    function queue(ms){
      timer=schedule(()=>{
        timer=null;
        if(!allowed())return;
        if(busy()){queue(100);return}
        if(advance())queue(delay());
      },ms);
    }
    function restart(){stop();if(allowed())queue(delay());}
    return {stop,restart};
  }
  const next=(index,count,wrap)=>count<2?null:index+1<count?index+1:wrap?0:null;
  const api={create,next};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.archiveAutoplay=api;
})(globalThis);
