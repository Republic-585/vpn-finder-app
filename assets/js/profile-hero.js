/* Telegram-like profile avatar expansion. Gesture is scoped to the identity hero. */
(()=>{
  const screen=document.getElementById("screen-profile");
  const view=screen?.querySelector(".profile-view");
  const avatar=view?.querySelector(".profile-photo-wrap");
  const name=view?.querySelector("#profile-name");
  const username=view?.querySelector("#profile-username");
  if(!screen||!view||!avatar||!name||!username||view.querySelector(".profile-hero"))return;

  const hero=document.createElement("div");
  hero.className="profile-hero";
  hero.setAttribute("aria-label","Профиль пользователя");
  view.insertBefore(hero,avatar);
  hero.append(avatar,name,username);

  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const expandedHeight=()=>clamp(window.innerHeight*.32,210,280);
  const transition="width 420ms cubic-bezier(.22,.72,.18,1),height 420ms cubic-bezier(.22,.72,.18,1),border-radius 420ms cubic-bezier(.22,.72,.18,1)";
  let startY=0,startX=0,startProgress=0,progress=0,dragging=false,verticalGesture=false;
  let activeTouchId=null;

  const setProgress=value=>{
    progress=clamp(value,0,1);
    const width=112+(window.innerWidth-112)*progress;
    const height=112+(expandedHeight()-112)*progress;
    const radius=56+(24-56)*progress;
    avatar.style.width=width+"px";
    avatar.style.height=height+"px";
    avatar.style.borderRadius=Math.max(0,radius)+"px";
  };

  const clearDragStyles=()=>{
    avatar.style.removeProperty("width");
    avatar.style.removeProperty("height");
    avatar.style.removeProperty("border-radius");
  };

  const settle=expanded=>{
    progress=expanded?1:0;
    avatar.style.transition=transition;
    avatar.style.width=avatar.getBoundingClientRect().width+"px";
    avatar.style.height=avatar.getBoundingClientRect().height+"px";
    avatar.style.borderRadius=getComputedStyle(avatar).borderRadius;
    void avatar.offsetWidth;
    hero.classList.toggle("is-expanded",expanded);
    screen.classList.toggle("profile-hero-expanded",expanded);
    requestAnimationFrame(()=>{
      clearDragStyles();
      const finish=event=>{
        if(event.target!==avatar||!["width","height","border-radius"].includes(event.propertyName))return;
        avatar.removeEventListener("transitionend",finish);
        avatar.style.removeProperty("transition");
      };
      avatar.addEventListener("transitionend",finish);
      window.setTimeout(()=>{
        avatar.style.removeProperty("transition");
        avatar.removeEventListener("transitionend",finish);
      },480);
    });
  };

  hero.addEventListener("touchstart",event=>{
    if(event.touches.length!==1)return;
    const touch=event.touches[0];
    startY=touch.clientY;
    startX=touch.clientX;
    startProgress=hero.classList.contains("is-expanded")?1:0;
    progress=startProgress;
    dragging=true;
    verticalGesture=false;
    activeTouchId=touch.identifier;
    avatar.style.transition="none";
  },{passive:true});

  hero.addEventListener("touchmove",event=>{
    if(!dragging||event.touches.length!==1)return;
    const touch=[...event.touches].find(item=>item.identifier===activeTouchId);
    if(!touch)return;
    const dx=touch.clientX-startX;
    const dy=touch.clientY-startY;
    if(!verticalGesture){
      if(Math.abs(dy)<7||Math.abs(dy)<Math.abs(dx)*1.15)return;
      verticalGesture=true;
    }
    event.preventDefault();
    setProgress(startProgress+dy/145);
  },{passive:false});

  const finishGesture=()=>{
    if(!dragging)return;
    dragging=false;
    activeTouchId=null;
    if(!verticalGesture){
      avatar.style.removeProperty("transition");
      clearDragStyles();
      return;
    }
    settle(progress>=.3);
  };
  hero.addEventListener("touchend",finishGesture,{passive:true});
  hero.addEventListener("touchcancel",finishGesture,{passive:true});

  window.addEventListener("resize",()=>{
    if(dragging)return;
    if(hero.classList.contains("is-expanded"))clearDragStyles();
  },{passive:true});
})();
