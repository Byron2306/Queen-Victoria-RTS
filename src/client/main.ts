import {initStandard,preferences,savePreference,standard} from './hud/standard'
import {describe,exportBackup,importBackup} from './hud/archive'
import {checkpoints} from './session/campaign'
import {journey} from './hud/journey'
import {atlas} from './hud/atlas'
import {kingdoms} from './session/overworld'
import {hall,importRoll} from './hud/vigil'
import {fieldAudio} from './render/field-audio'
import './style.css'
import {beginChapter, chapters, readCampaign, setCampaign, wonChapter} from './session/campaign'
import {rules} from '../sim/difficulty'
import {showGuide} from './hud/field-guide'
import { startPhaserGame } from './phaser/bootstrap'
import { assetUrl } from './assets/base-url'
import {
  installLiveDebugOverlay,
} from './debug/live-debug-overlay'

const root = document.getElementById('queen-victoria-rts')

if (
  window.location.search.includes('debug=1')
) {
  installLiveDebugOverlay()
}

if (!root) {
  throw new Error('Missing Queen Victoria RTS root')
}

initStandard()
root.innerHTML = `
  <div id="title-screen">
    <small id="release">R7C · Long Live the Queen</small>
    <button id="standard" type="button">Settings</button>
    <img
      id="title-background"
      src="${assetUrl('assets/title/title-screen.png')}"
      alt="Queen Victoria RTS"
    />

    <button
      id="start-skirmish"
      type="button"
      aria-label="Start Skirmish"
    ><span>Skirmish</span></button>

    <button id="credits" type="button" aria-label="Credits"><span>Credits</span></button>
    <button id="campaign" type="button">Royal campaign</button>
    <button
      id="music-toggle"
      type="button"
      aria-label="Toggle all sound"
    >
      ♫
    </button>
  </div>
`

const title = document.getElementById('title-screen')
const start = document.getElementById('start-skirmish')
const musicToggle = document.getElementById('music-toggle')

const titleMusic = new Audio(
  assetUrl('assets/audio/title-theme.mp3'),
)

const battleMusic = new Audio(
  assetUrl('assets/audio/battle-loop.mp3'),
)

titleMusic.loop = true
titleMusic.volume = 0.5

battleMusic.loop = true
battleMusic.volume = 0.42

let musicEnabled = !preferences.mute
function updateSound(){
  if(!musicToggle) return
  musicToggle.setAttribute('aria-pressed',String(musicEnabled))
  musicToggle.textContent=musicEnabled?'♫':'🔇'
}
updateSound()
document.getElementById('standard')!.onclick=()=>standard(k=>{
  if(k!=='mute') return
  musicEnabled=!preferences.mute
  updateSound()
  if(musicEnabled) void startTitleMusic()
  else titleMusic.pause()
})

async function startTitleMusic(): Promise<void> {
  if (!musicEnabled) return

  try {
    await titleMusic.play()
  } catch {
    // Mobile browsers require an interaction first.
  }
}

async function startBattleMusic(): Promise<void> {
  titleMusic.pause()
  titleMusic.currentTime = 0

  if (!musicEnabled) return

  try {
    battleMusic.currentTime = 0
    await battleMusic.play()
  } catch {
    // Playback can be retried after another user gesture.
  }
}

musicToggle?.addEventListener('click', async () => {
  musicEnabled = !musicEnabled
  savePreference("mute",!musicEnabled)
  updateSound()

  if (!musicEnabled) {
    titleMusic.pause()
    battleMusic.pause()
    musicToggle.textContent = '🔇'
    return
  }

  musicToggle.textContent = '♫'

  if (title) {
    await startTitleMusic()
  } else {
    await battleMusic.play()
  }
})

document.getElementById('credits')!.onclick = () => showGuide({title:'Queen Victoria RTS',lines:[
  'R7C · Long Live the Queen', 'A tactical chess game by Byron2306', 'Built with Phaser · Triptych battlefield',
  'Victoria, the Shadow King, the royal company and battlefield sounds created with OpenAI Sound.',
  'Royal campaign art created with OpenAI image generation.',
]})
const campaignButton = document.getElementById('campaign')!
const saved = readCampaign()
if(saved) importRoll(saved.company)
if (saved) campaignButton.textContent = 'Campaign · '+kingdoms[saved.chapter]!
campaignButton.onclick = () => {
  const launch=(run:ReturnType<typeof beginChapter>)=>{setCampaign(run);start?.click()}
  const openMap=(run:ReturnType<typeof beginChapter>)=>atlas(run,launch)
  const startChapter = () => atlas(beginChapter(),launch,undefined,true)
  const backups=[
    ...(saved?[{label:'Export backup',run:()=>exportBackup(saved)}]:[]),
    {label:'Import backup',run:importBackup},
  ]
  const warnings=checkpoints.notice?[checkpoints.notice]:[]
  const reset = () => showGuide({title:'Restart campaign?',lines:['This replaces the campaign saved in this browser.'],actions:[{label:'Replace save',run:startChapter}]})
  if(saved?.road) {
    showGuide({title:'The Roads of War',lines:[...warnings,describe(saved),...saved.road.log],actions:[
      {label:'Resume journey',run:()=>journey(saved,launch)},...backups,{label:'New campaign',run:reset}]})
    return
  }
  const chapter = saved?.chapter ?? 0
  const mission = chapters[chapter]!
  showGuide({title:'The Five Kingdoms · '+kingdoms[chapter],lines:[
    ...warnings,
    ...(saved?[describe(saved)]:[]),
    'Secure two foreign passages to besiege the Obsidian Throne. A third is optional.',
    mission.title+' · '+mission.rival+(saved?' · '+rules(saved.world).name:''),
    'War → Siege camp · Inspect the commander, intercept attacks or fire trebuchets. Invasions need one breach and the throne needs two.',
    mission.goal+' Defeating the Shadow King always wins.',
    'Court → Dynasty · One diplomatic act per round. Name an heir and beat Isolde by round six to avoid rebellion.',
    'Court → Whispers · Protect your adviser by round four. Each round allows one secret operation and public business.',
    'Tap either portrait during battle to replay dialogue.',
    'HP refills between battles. Untreated wounds, friendships, specialisations, rank, reserves and Victoria’s XP carry over.',
    'Purchases, deployments, rulings and committed turns save here. Queued tactical orders are temporary. Export a backup to move devices.',
  ],actions:saved ? [
    {label:'Kingdom map',run:()=>openMap(saved)},
    {label:wonChapter(chapter,saved.world)?saved.crown?'View coronation':'View victory':'Resume campaign',run:()=>{setCampaign(saved);start?.click()}},
    {label:'Hall of the Fallen',run:()=>hall()},
    ...backups,{label:'New campaign',run:reset},
  ] : [{label:'Kingdom map',run:checkpoints.notice?reset:startChapter},{label:'Hall of the Fallen',run:()=>hall()},...backups]})
}
start?.addEventListener('click', async () => {
  if(start?.hasAttribute("disabled")) return
  start?.setAttribute("disabled","")
  fieldAudio.start(battleMusic, musicEnabled)
  void startBattleMusic()
  const loading=document.createElement('div')
  loading.className='royal-loading'
  loading.role='status'
  loading.textContent='Mustering the royal company…'
  root!.append(loading)

  title?.remove()

  try {
    await startPhaserGame()
  } catch {
    loading.remove()
    showGuide({title:'The battlefield could not load',required:true,lines:['Check your connection and reload the game.'],
      actions:[{label:'Reload',run:()=>location.reload()}]})
  }
})

document.addEventListener(
  'pointerdown',
  () => {
    void startTitleMusic()
  },
  { once: true },
)
