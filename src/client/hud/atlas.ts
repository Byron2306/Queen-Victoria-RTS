import {score as music} from '../render/score';
import {briefings} from './briefing';
import {levels,rules as campaignRules,type Difficulty} from '../../sim/difficulty';
import {showGuide} from './field-guide';
import {journey} from './journey';
import {depart} from '../session/roads';
import {chapters,wonChapter,type Campaign} from '../session/campaign';
import {foreign,kingdoms,march,options,route,secured,standing,treasury,victories,type Passage} from '../session/overworld';
import {envoys,realms} from '../../sim/dynasty';
import {assetUrl} from '../assets/base-url';

const positions=[[16,57],[50,24],[84,57],[50,88],[50,56]] as const;
const letters=[
  'The watchfires went out one by one. My brother held the last tower. I mean to find him.',
  'Our pass is buried in snow. Light the high beacon and my smiths will see you across.',
  'Bring me the crown, Victoria. Your brother has grown tired of waiting.',
  'My ships sail by lantern light. Secure the southern shore before the tide takes us.',
  'The abbey carts are ready. Give us three safe havens and no one gets left behind.',
];
export function atlas(run:Campaign,enter?:(next:Campaign)=>void,back?:()=>void,fresh=false) {
  const guide=briefings();
  const panel=document.createElement('dialog');
  panel.className='field-guide atlas';
  for(const event of ['touchstart','touchend','touchmove','pointerdown','pointerup','mousedown','mouseup','wheel']) panel.addEventListener(event,e=>e.stopPropagation());
  panel.setAttribute('aria-label','The Five Kingdoms');
  const add=<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,text='',css='')=>{
    const el=document.createElement(tag);
    el.className=css;el.textContent=text;parent.append(el);return el;
  };
  const button=(parent:HTMLElement,label:string,fn:()=>void,css='')=>{
    const el=add(parent,'button',label,css);el.onclick=fn;return el;
  };
  const wins=secured(run),lands=victories(run).length;
  const won=wonChapter(run.chapter,run.world);
  const travel=!!enter&&won&&run.chapter!==2;
  const path=route(run);
  const d=run.world.council!.dynasty!;
  let selected=travel?(lands>=2?2:kingdoms.findIndex((_,i)=>options(run,i).length)):run.chapter;
  const head=add(panel,'header');
  add(head,'h2','The Five Kingdoms');
  add(head,'small',lands>=2?'Gates open · '+lands+' passages':'Passages '+lands+' / 2 needed');
  button(head,back?'Back':'Close',()=>panel.close());
  const layout=add(panel,'div','','map-layout');
  const map=add(layout,'div','','realm-map');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 150 100');
  svg.setAttribute('aria-hidden','true');
  map.append(svg);
  const pins=positions.map(([x,y],i)=>{
    const r=foreign(i);
    const completed=wins.find(m=>m.id===i);
    const status=completed?completed.via==='war'?'Conquered':'Secured':i===run.chapter?'Here':r?standing(run,r):lands<2?'Locked':'Siege';
    const pin=button(map,kingdoms[i]!,()=>{selected=i;draw();},'map-pin');
    pin.style.left=x+'%';pin.style.top=y+'%';
    pin.dataset.state=status;
    add(pin,'small',status);
    return pin;
  });
  const book=add(layout,'section','','realm-book');
  book.setAttribute('aria-live','polite');
  function draw(confirm?:Passage) {
    svg.replaceChildren();
    const road=(a:number,b:number,preview=false)=>{
      const [x,y]=positions[a]!,[u,v]=positions[b]!;
      const line=document.createElementNS(svg.namespaceURI,'path');
      line.setAttribute('d','M'+x*1.5+' '+y+' Q'+(x+u)*.75+' '+((y+v)/2-10)+' '+u*1.5+' '+v);
      if(preview) line.setAttribute('class','proposed');
      svg.append(line);
    };
    path.slice(1).forEach((m,i)=>road(path[i]!.id,m.id));
    pins.forEach((pin,i)=>pin.setAttribute('aria-pressed',String(i===selected)));
    const r=foreign(selected),mission=chapters[selected]!;
    const choices=options(run,selected);
    if(travel&&choices.length) road(run.chapter,selected,true);
    book.replaceChildren();
    book.scrollTop=0;
    const envoy=add(book,'div','','map-envoy');
    if(r) {
      const icon=add(envoy,'i','','envoy');
      const i=realms.indexOf(r);
      icon.style.backgroundImage='url("'+assetUrl('assets/ui/envoys.webp')+'")';
      icon.style.backgroundPosition=(i%2)*100+'% '+Math.floor(i/2)*100+'%';
    }
    const title=add(envoy,'div');
    add(title,'small',r?envoys[r].name+' · '+d.relations[r]+'/100':selected===0?'Queen Victoria':'The Shadow King');
    add(title,'h3',mission.title);
    if(confirm) {
      const war=confirm==='war',cash=treasury(run,selected,confirm);
      add(book,'strong',war?'A declaration of war':confirm==='accord'?'Safe conduct · 4 Crown':'Orders to march');
      const retaliation=realms.filter(h=>h!==r&&d.spouse!==h&&!d.wars?.includes(h)&&d.relations[h]<35);
      if(war&&retaliation.length) add(book,'strong','Also declares war · '+retaliation.join(', '));
      if(r) add(book,'p',war?'This embassy closes permanently. Relations fall to zero. Other courts lose 15 relations. '+envoys[r].patron+' loses 20 loyalty. Isolde gains 15. A hostile levy fights here and at the throne.':
        envoys[r].patron+' gains 10 loyalty. Relations rise by 10 after opening the border. Victory adds 1 Crown to each later opening treasury.');
      else add(book,'p','The siege ends the campaign. Each conquered realm sends a levy and 2 Crown to the Shadow.');
      if(war||confirm==='siege') add(book,'strong','Siege · Breach '+(war?'one fort':'two forts')+' or kill the King. Order trebuchets from War → Siege camp.');
      add(book,'p','Opening Crown · Victoria '+cash.victoria+' / Shadow '+cash.obsidian);
      button(book,war?'Confirm war':'March to '+kingdoms[selected],()=>{
        const next=march(run,selected,confirm);
        if(!next||!enter) return;
        panel.onclose=()=>panel.remove();
        panel.close();journey(depart(next),enter);
      },war?'war':'march');
      button(book,'Cancel',()=>draw());
      return;
    }
    const state=r?standing(run,r):'';
    add(book,'p','“'+(state==='War declared'||state==='At war'?'You have our answer. The next rider who crosses this border will carry a sword.':letters[selected])+'”','map-quote');
    add(book,'b',mission.goal);
    const plans=[
      'Opening manoeuvres · A pawn can guard the beacon while Victoria extends supply.',
      'Mountain passes · Knights can jump the approach and charge defenders in the beacon zone.',
      'Final siege · Supply '+campaignRules(run.world).siegeCrew+' troops besides royalty to breach a full gate in one volley.',
      'Harbour crossing · A bishop can fire across the channel at mounted patrols.',
      'Forest evacuation · Leave pawns in the beacon zones to absorb attacks.',
    ];
    if(!wins.some(m=>m.id===selected))add(book,'p',plans[selected]!);
    const done=wins.find(m=>m.id===selected);
    if(done) add(book,'p',done.via==='war'?'Conquered · A hostile levy awaits at the throne.':'Secured · '+(r?'Your army gains 1 Crown at each future muster.':'The road east lies open.'));
    else if(selected===run.chapter) add(book,'p','Current battlefield · '+mission.rival);
    else if(selected===2&&lands<2) add(book,'p','Secure any two foreign kingdoms to open the gates.');
    else if(r) add(book,'p',state==='Alliance'?'Allied · +3 starting Crown.':state==='Closed border'?'Border sealed. Buy safe conduct or invade.':state==='War declared'||state==='At war'?'Their court has declared war. Entry requires battle.':'Open border · Peaceful victory funds later marches.');
    if(travel) for(const via of choices) button(book,via==='war'?(state==='War declared'||state==='At war'?'Answer the challenge':'Declare war'):via==='accord'?'Buy passage · 4 Crown':via==='siege'?'Begin siege':'Request passage',()=>draw(via),via==='war'?'war':'march');
    if(!travel&&enter&&selected!==run.chapter) book.prepend(button(book,'Find army',()=>{selected=run.chapter;draw()}));
    if(!travel&&enter&&selected===run.chapter) book.prepend(button(book,won?'View victory':fresh?'Begin the march':'Resume campaign',()=>{
      panel.onclose=()=>panel.remove();panel.close();
      if(!fresh) return enter(run);
      showGuide({title:'Choose campaign difficulty',required:true,leadAction:true,leadCount:3,
        lines:[
          'Story · Gain 1 extra Crown each round. The enemy has three orders and slower commander powers. No beacon defeat. Four supplied troops can fully crew trebuchets.',
          'Standard · Four enemy orders. Commander powers start in round three. Defend against four enemy beacons.',
          'Veteran · The enemy earns 1 extra Crown each round, targets your beacons and unlocks powers in round two. Defend against three enemy beacons.',
          'Standard and Veteran · Capture needs a supplied square beside the beacon. A lone enemy in its zone stops income and victory credit. Guard the road or build a depot.',
          'Three consecutive dusks at or above the enemy beacon limit mean defeat. Contest a beacon to interrupt control. Difficulty lasts for the campaign.',
        ],
        actions:[...(Object.keys(levels) as Difficulty[]).map(difficulty=>({
          label:levels[difficulty].name,run:()=>{
            const world={...run.world,difficulty};
            journey(depart({...run,world,start:world}),enter);
          }
        })),{label:'Back to map',run:()=>atlas(run,enter,back,true)}]});

    },'march'));
    if(!travel&&selected!==2) add(book,'small','Choose your next road after victory.');
    if(travel&&!choices.length) add(book,'small','Select an unvisited kingdom on the map.');
    if(travel){
      const destination=selected===2&&lands>=2;
      const alternative=[1,4,3,2].find(i=>i!==selected&&options(run,i).length);
      guide(book,destination?'throne':'roads',destination?[
        ['The gates are open','You secured '+lands+' foreign passages. Begin siege previews the final march. Check your opening Crown before confirming.'],
        ['Two breaches','Take two forts alongside your beacon objective or kill the Shadow King. Each realm conquered by force sends a levy and 2 Crown against you.'],
      ]:[
        ['Choose a road',choices.length?kingdoms[selected]+' · '+state+'. The dotted road is a preview. You need '+Math.max(0,2-lands)+' more foreign victories to unlock Obsidian.':'Select an unvisited kingdom. Two foreign victories open Obsidian.'],
        ['Compare the cost',choices.includes('accord')?'Safe conduct takes 4 Crown from your next opening treasury. A declaration of war brings hostile levies.':choices.includes('passage')?'Peaceful passage avoids a hostile levy. Winning this way adds 1 Crown to later musters.':choices.includes('war')?'This realm demands war. Inspect other borders before you commit.':'Read each envoy’s terms before choosing a road.'],
        ['Review the march','Choose a route to preview the treasury. Cancel returns here. Confirming war closes the embassy permanently.'],
      ],alternative===undefined?undefined:['Inspect '+kingdoms[alternative],()=>{selected=alternative;draw()}]);
    }else if(!won){
      guide(book,'atlas',[
        ['Your banner · '+kingdoms[run.chapter],'Tap a kingdom to inspect its mission. Your army stays put. '+(fresh?'Begin the march starts in Westhaven.':'Resume returns to your current battle.')],
        ['Two foreign victories','After Westhaven, win in two of the Fjords, Green March and Sun Coast to open Obsidian. The third passage is optional.'],
        [kingdoms[selected]!,r?'Relations here are '+d.relations[r]+'/100. Open Royal Court → Dynasty during battle to improve them.':'The book shows this battlefield’s goal. Open another border to compare the envoy and mission.'],
      ],selected===run.chapter?['Inspect '+kingdoms[run.chapter===1?4:1],()=>{selected=run.chapter===1?4:1;draw()}]:['Inspect home front',()=>{selected=run.chapter;draw()}]);
    }
    if(r) {
      const rules=add(book,'details');
      add(rules,'summary','Border rules');
      add(rules,'p','Treaties, marriage or 65 relations grant an alliance. Below 45 closes the border. Below 20 triggers war unless allied. A declared war lasts the campaign.');
    }
  }
  draw();
  panel.onclose=()=>{panel.remove();back?.();};
  document.body.append(panel);music.accompany(panel,'cartographer');panel.showModal();
}
