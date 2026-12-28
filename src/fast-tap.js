export function fastTapButton(target){
  return target?.closest?.('button:not(:disabled)')||null;
}

export function createFastTapGuard(){
  let tap=null,dispatching=false,suppressNativeClick=false;

  return {
    get dispatching(){return dispatching},
    pointerDown(event,now=performance.now()){
      // A new press means the previous tap's delayed click should already have arrived.
      suppressNativeClick=false;
      if(!['touch','pen'].includes(event.pointerType)||event.button!==0)return;
      const button=fastTapButton(event.target);
      if(!button)return;
      tap={button,pointerId:event.pointerId,x:event.clientX,y:event.clientY,at:now};
    },
    pointerCancel(){tap=null},
    pointerUp(event,now=performance.now()){
      const current=tap;tap=null;
      if(!current||current.pointerId!==event.pointerId||current.button!==fastTapButton(event.target)||now-current.at>650||Math.hypot(event.clientX-current.x,event.clientY-current.y)>12)return null;
      // Keep suppressing until the next press. A blocking alert can delay the native click past any short timeout.
      suppressNativeClick=true;
      return current.button;
    },
    beginDispatch(){dispatching=true},
    endDispatch(){dispatching=false},
    consumeClick(){
      if(dispatching||!suppressNativeClick)return false;
      return true;
    }
  };
}
