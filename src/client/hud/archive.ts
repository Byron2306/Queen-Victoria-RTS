import {chapters,checkpoints,decodeCampaign,setCampaign,wonChapter,type Campaign} from '../session/campaign';
import {rules} from '../../sim/difficulty';
import {showGuide} from './field-guide';

export function describe(run:Campaign){
  const where=run.road?'Journey · '+['Summons','Caravan','Ambush','Hidden site','Arrival'][run.road.step]:
    run.crown?run.crown.ruler:wonChapter(run.chapter,run.world)?'Victory':
    run.world.match.status==='active'?'Round '+run.world.turn.round:'Battle ended';
  return [chapters[run.chapter]!.title,rules(run.world).name,where].join(' · ');
}

export function exportBackup(run:Campaign){
  const file=new Blob([JSON.stringify({format:'victoria-campaign-1',run})],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(file);
  link.download='Victoria-'+chapters[run.chapter]!.title.replaceAll(' ','-')+'-R'+run.world.turn.round+'.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export function parseBackup(raw:string){
  try {
    const archive=JSON.parse(raw);
    if(archive.format!=='victoria-campaign-1')return null;
    return decodeCampaign(JSON.stringify(archive.run));
  }catch{return null;}
}

export function importBackup(){
  const file=document.createElement('input');
  file.type='file';
  file.accept='.json,application/json';
  const invalid=()=>showGuide({title:'Cannot restore backup',lines:[
    'Choose a valid Queen Victoria campaign backup under 5 MB. Your current save is unchanged.',
  ]});
  file.onchange=async()=>{
    const chosen=file.files?.[0];
    if(!chosen)return;
    if(chosen.size>5_000_000)return invalid();
    let raw:string;
    try{raw=await chosen.text();}catch{return invalid();}
    const run=parseBackup(raw);
    if(!run)return invalid();
    showGuide({title:'Restore campaign?',lines:[describe(run),
      'Restoring replaces the campaign on this device. Settings and the Hall of the Fallen stay here.'],
      actions:[{label:'Restore campaign',run:()=>{
        if(checkpoints.save(run))location.reload();
        else showGuide({title:'Restore failed',lines:[checkpoints.notice]});
      }}]});
  };
  file.click();
}

export function returnToTitle(run:Campaign){
  if(setCampaign(run)){location.reload();return;}
  showGuide({title:'Progress unsaved',lines:[checkpoints.notice,'Leaving now discards unsaved progress.'],
    actions:[{label:'Export backup',run:()=>exportBackup(run)},{label:'Leave without saving',run:()=>location.reload()}]});
}

export function recoveryActions(){
  const previous=checkpoints.previousSave();
  if(!previous)return [];
  return [{label:'Previous checkpoint',run:()=>showGuide({
    title:'Recover previous checkpoint?',
    lines:[describe(previous),'Restoring makes this your active campaign. Your current save becomes the previous checkpoint.'],
    actions:[
      {label:'Export previous',run:()=>exportBackup(previous)},
      {label:'Restore previous',run:()=>{
        if(checkpoints.restorePrevious(previous))location.reload();
        else showGuide({title:'Restore failed',lines:[checkpoints.notice]});
      }},
    ],
  })}];
}
