import { counterForm, markTitan, titanBarriers, titanIds, titans, titanUnlocked, type TitanId } from './game/titan';
import type { GiantSetup } from './game/giantFight';
import { AnswerScaffold } from './ui/AnswerScaffold';
import {numeralStart, planNumeral} from './learning/numeralFoundation';
import {advancedKotoba, circuits, planKotoba} from './learning/kotoba';
import { LessonAudio } from './ui/LessonListen';
import { setTurnReminder, trackPlayTime, turnReminderEnabled } from './game/playClock';
import { TurnHandover } from './ui/TurnHandover';
import { HangarActions } from './ui/HangarActions';
import {PlayCue} from './ui/PlayCue';
import { FoundationMission } from './ui/FoundationMission';
import { foundationMode, planLesson, supportedKana, type FoundationResult, type FrozenLesson } from './learning/foundation';
import { boardFoundationId, boardStudySession, frozenFoundation, rememberFoundationChoice, rememberFoundationSupport, rememberKanaAttempt, settleFoundation } from './game/foundationSlots';
import { offeredBoardQuestion, prepareCognitiveFoundation } from './game/save';
import { adaptQuestionLevel, equivalentQuestion } from './learning/adaptiveQuestions';
import { learningAttempt, learningFact } from './learning/learningEngine';
import { commitStudy, practiceVariant, stateForStudy, questionLevel, studyOffer, studySeed, updateStudyAttempt, type StudyGateState } from './game/studyV90';
import { acknowledgeParentAnalyticsGate, prepareBoardStudy, upgradeSugorokuDeck } from './game/save';
import { applyUpdate, calmForUpdate, subscribeUpdate, updateReady } from './updates';
import { analyticsReasonBits, noteParentAnalyticsDay } from './game/parentAnalyticsV1';
import { cancelFocus, readFocus, reserveFocus, settlePracticeFocus, withPracticeFocus, type FocusKind } from './game/parentFocusV101';
import { FIGHT_SECONDS, type Awakening } from './game/fight';
import { wantedTarget, type BossId, type PatrolBoost, type WantedProgress } from './game/wanted';
import { WantedRosterV92 } from './ui/WantedRosterV92';
import { battleStats, consumeBoost, progression } from './game/progressionV91';
import { patrolProof, type PatrolProof } from './game/patrolQualityV91';
import { HangarProgressV91 } from './ui/HangarProgressV91';
import { openPatrolCapsule } from './game/autoGachaV100';
import { voiceIds } from './audio/voice';
import './ui/autoJourneyV100.css';
import { HangarScenery } from './ui/StagePicker';
import { AdventureMap, type JournalStop } from './ui/AdventureMap';
import { JourneyGate } from './ui/JourneyGate';
import { JourneyTicket } from './ui/JourneyTicket';
import { acknowledgeGate, isNightUnlocked, journeyMap, migrateIdleJourney, nextWorld, replayGate, sameRide, type JourneyRide, type JourneyTour, type PendingGate } from './game/journeyV1';
import { arenaFor, worldFor, worlds, type WorldId } from './game/worlds';
import { stageFor, places, visit, type Arena } from './game/stages';
import { View, Zukan3D, Hangar3D, HomeRobo3D, GiantBattle3D } from './three/View';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { applyKaiserFoundationCommands, beforePlay, bindKaiserCloud, cloudLoading, kaiserCloud } from './cloud/kaiserCloud';
import { CloudLoading } from './cloud/ui';
import { sound } from './audio/sound';
import { diceClipTexts, eventCalls } from './audio/diceClips';
import { missionVoice } from './learning/missionVoice';
import { brainKey, createMission, isBrain, numberFeedback, ranks, type Mode, type Question } from './learning/curriculum';
import { brainLabel, brainMenu, brainMenuIds, brainVoices, isBrainKind, menuOf } from './learning/brain';
import { recordDots } from './learning/dots';
import { recordTangram } from './learning/tangram';
import { awakenedBoss, bossCard, rivalStage, rivalUnlocked, cards, isBoss, roster, station, type Station } from './game/routes';
import { RouteMap } from './ui/RouteMap';
import { Enemy } from './ui/Enemy';
import { Pilot } from './ui/Pilot';
import { collect, completeMission, dailyLimitReached, dayKey, emblems, equippedStars, owns, parts, partStars, recordBrain, withToday, type Category, type Save, type SugorokuReward, type BoardAngle, isBoardAngle, startJourney, questionsForSugoroku, storeSugorokuMaze, markMoraAttempt, startSpatialPractice, advanceSpatialPractice, saveSpatialPracticeInput, latchSpatialPractice, finishSpatialPractice, storeSugorokuSpatial, syncSugorokuProgress, commitSugorokuAnswer, completeSugoroku, visualSugorokuBoss, startCognitive, questionForCognitive, commitCognitiveAnswer, assistCognitive, practiceCognitive, advanceCognitive, redoCognitive } from './game/save';
import { chargeGiantQuestion, giantTicketState, grantGiantTicket, spendGiantTicket } from './game/giantTicket';
import { EnergyCheck, EnergyInvitation } from './ui/EnergyCheck';
import { energyCheckDate, energyCheckOffer } from './cog/energyCheck';
import { queueCogProbe, recordKaiserObservation, skipEnergyCheck, skippedEnergyCheck } from './cog/localReport';
import { CogObservationContext } from './cog/observation';
import type {CogForm,CogProbe} from './cog/protocol';
import type {CheckSettings} from './cog/heldOut';
import './three/giant-battle.css';
import { HapticButton as Tap } from './ui/HapticButton';
import { PilotSwitch, PilotMark } from './ui/PilotSwitch';
import { familySync } from './family/sync';
import { newPilotSave, pilotSaveKey, pilotSlotSession, readActivePilot, selectPilot, type PilotCommit, type PilotId } from './game/pilotProfiles';
import { BattleMission } from './ui/BattleMission';
import { PracticePair } from './three/MissionPair';
import { CognitivePuzzle } from './ui/CognitivePuzzle';
import { MoraResult } from './ui/MoraMission';
import { isCognitive, type CognitiveKind } from './learning/cognitive';
import { composeVoices } from './learning/compose';
import { moraVoices } from './learning/mora';
import './cognitive-session.css';
import './ui/WantedNotice.css';
import './polish-v130.css';
import './polish-v131.css';
import { Capsule } from './ui/Capsule';
import type { CapsuleDrop } from './game/gacha';
import { shortParts, cardName, categoryNames } from './ui/labels';
import { paint, robotLook } from './game/parts';
import { partPictogram } from './ui/partPictogram';
import { awakenedName, awakenedSet } from './game/sets';
import { EyeBreak } from './ui/Daily';
import { Theater } from './ui/Theater';
import { Parent } from './ui/Parent';
import { brainLines, cognitiveLabels, diceTexts, lines, pilotLines, sugorokuLines } from './audio/lines';
import { SugorokuBoard } from './ui/SugorokuBoard';
import { boardReducer, currentBoardChallenge, diceOrigin, isGoal, questionBatch, questionKind, type BoardAction, type BoardSlotId } from './game/sugoroku';

import type { MazeProgress } from './learning/maze';
import { isSpatial, spatialStations, type SpatialKind } from './learning/spatial';
import { spatialAttemptId, spatialQuestionFor, type SpatialInput } from './game/spatialPractice';
import { routeAllows, routeLimit, setProgressTheme, type ProgressLevel } from './game/progressSettings';
import { SpatialMission } from './ui/SpatialMission';
import { ShareMission } from './ui/ShareMission';
import { isShare, shareVoices } from './learning/share';
import { shareAttemptId, shareInputSolved, shareQuestionFor, type ShareInput } from './game/sharePractice';
import { advanceSharePractice, finishSharePractice, latchSharePractice, saveSharePracticeInput,
  startSharePractice, storeSugorokuShare } from './game/save';

import { GridMapMission } from './ui/GridMapMission';
import { isGridMap } from './learning/gridMap';
import { gridMapAttemptId, gridMapInputSolved, gridMapQuestionFor, type GridMapInput } from './game/gridMapPractice';
import { advanceGridMapPractice, finishGridMapPractice, latchGridMapPractice, saveGridMapPracticeInput,
  startGridMapPractice, storeSugorokuGridMap } from './game/save';

import { StoryMission } from './ui/StoryMission';
import { isStory } from './learning/story';
import { storyAttemptId, storyInputSolved, storyQuestionFor, type StoryInput } from './game/storyPractice';
import { advanceStoryPractice, finishStoryPractice, latchStoryPractice, saveStoryPracticeInput,
  startStoryPractice, storeSugorokuStory } from './game/save';

import { Tier2Mission } from './ui/Tier2Mission';
import {isTier2,tier2AttemptId,tier2QuestionFor,tier2Solved,type Tier2Input,type Tier2Kind} from './game/tier2Practice';
import {advanceTier2Practice,finishTier2Practice,latchTier2Practice,saveTier2PracticeInput,startTier2Practice,storeSugorokuTier2} from './game/save';

type Screen = 'adventure-map' | 'gate-replay' | 'board-retry' | 'journey-retry' | 'journey-gate' | 'journey-break' | 'tier2-practice' | 'story-practice' | 'gridmap-practice' | 'share-practice' | 'spatial-practice' | 'numbers' | 'numeral-practice' | 'kotoba-practice' | 'cognitive' | 'sugoroku' | 'pilot' | 'test' | 'wanted' | 'titan' | 'map' | 'title' | 'home' | 'letters' | 'brain' | 'mission' | 'capsule' | 'saved-gift' | 'theater' | 'break' | 'finish' | 'hangar' | 'book' | 'parent' | 'dock' | 'practice' | 'energy-check';
const cognitiveVoices = { compose: composeVoices, mora: moraVoices };
type BoardRunKey = Pick<NonNullable<Save['sugoroku']>, 'v'|'seed'|'atPlay'|'atDistance'|'journeyRide'>;
const boardStudyId=(b:BoardRunKey,n:number)=>boardStudySession(b)+':'+n;
const voiceOwnsPrompt=(q:Question)=>q.kind==='story'||q.kind==='mora'||(q.kind==='read'&&!q.support)||(q.kind==='memory'&&q.task==='heard');
const sameBoard = (a:BoardRunKey,b:BoardRunKey) => a.v===b.v && a.seed===b.seed && a.atPlay===b.atPlay && a.atDistance===b.atDistance && sameRide(a.journeyRide,b.journeyRide);

const foundationCharge=(result:FoundationResult):1|2 => ['independent','probe-correct','quantity-match','quantity-counted','quantity-independent','quantity-loaded','kana-independent','numeral-independent'].includes(result)?2:1;

function saveMessage(result:PilotCommit) {
  if ('error' in result) {
    if (result.error==='stale') return 'きろくを ほぞん できないよ。別の画面で変更されました。再読み込みしてください。';
    if (result.error==='quota') return 'きろくを ほぞん できないよ。端末の空き容量を確認してください。';
    return 'きろくを ほぞん できないよ';
  }
  return result.analytics==='trimmed' ? '保存容量が少ないため、学習記録の詳細を一部省きました。'
    : result.analytics==='paused' ? '遊びは保存しましたが、学習記録は一部保存できませんでした。' : '';
}

// Use only observed support. A same-item touch, drag or unfinished placement
// is not another answer. The study reducer handles retries and unknown causes.
function studyReasons(gate:StudyGateState, slips=0, fallback=false, replay=false) {
  return (gate.revision && !gate.misses ? analyticsReasonBits.hint : 0) |
    (slips ? analyticsReasonBits.slip : 0) |
    (fallback ? analyticsReasonBits.fallback : 0) |
    (replay ? analyticsReasonBits.replay : 0);
}

const categoryIcons = { head: '🪖', wing: '🪽', weapon: '⚔️', shield: '🛡️', color: '🎨', shoulder:'🦾', aura:'✨', nose:'🚅', livery:'🌈', emblem: '⭐' };

function PracticePips({index}: {index: number}) {
  return <div className="practice-pips" role="img" aria-label={Math.min(index + 1, 5) + ' / 5'}>
    {Array.from({length:5}, (_, i) => <i key={i} data-step={i < index ? 'done' : i === index ? 'current' : undefined}/>)}
  </div>;
}

function ParentLock({ open }: { open: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(hintTimer.current); }, []);
  const cancel = () => { clearTimeout(timer.current); setHolding(false); };
  return <><button className="utility gear" aria-label="おうちのひと" data-holding={holding || undefined}
    onPointerDown={event => {
      if (event.button !== 0) return;
      cancel();
      setHint(false);
      setHolding(true);
      timer.current = setTimeout(open, 900);
    }}
    onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
    onContextMenu={event => event.preventDefault()}
    onClick={event => {
      if (!event.detail) { open(); return; }
      clearTimeout(hintTimer.current);
      setHint(true);
      hintTimer.current = setTimeout(() => setHint(false), 1800);
    }}>⚙️</button>{hint && <span className="gear-hint" role="status">おうちのひとを よんでね · ⚙ ながおし</span>}</>;
}

function Stage({ save, arena, pose, onPose, reduced, focus }: { arena?: Arena; focus?: Category; save: Save; pose?: number; onPose?: () => void; reduced: boolean }) {
  const stars = equippedStars(save);
  return <div className="robot-stage">
    <div className="stage-rings" aria-hidden="true" />
    <View>
      <HomeRobo3D weaponLevel={battleStats(save).weaponLv} arena={arena} focus={focus} reduced={reduced} robot={robotLook(save)} stars={stars} pose={pose ?? 0}/>
    </View>
    {onPose && <button type="button" className="pose-trigger" aria-label="カイザーの きめポーズ" onClick={onPose}><span aria-hidden="true">👆</span></button>}
  </div>;
}

// A redeemed lunar ticket is the only day → night connection. Legacy
// finales keep their own ceremony without accidentally entering the encore.
function connection(gate:PendingGate, ready:Save):JourneyTour | undefined {
  if (gate.kind==='finale') return gate.from==='moon' && isNightUnlocked(ready) ? 'night' : undefined;
  return gate.to===nextWorld(ready,gate.tour) ? gate.tour??'day' : undefined;
}

const battleControlKey = 'mojikazu-kaiser:battle-controls';

export default function App() {
  const [classicBattle, setClassicBattle] = useState(() => localStorage.getItem(battleControlKey) === 'classic');
  const [activePilot, setActivePilot] = useState(readActivePilot);
  const [pilotEpoch, setPilotEpoch] = useState(0);
  const owner = useRef({ id:activePilot, epoch:0 });
  // Every committed slot write (1 question / lap / battle) goes to the v1 report link and the family cloud.
  const [slots] = useState(()=>pilotSlotSession(id=>{familySync.committed(id);kaiserCloud.committed(id);}));
  useEffect(()=>familySync.listen(),[]);
  const loadingCloud = useSyncExternalStore(cloudLoading.subscribe, cloudLoading.get);
  const [save, setSave] = useState(() => slots.read(activePilot));
  const saveRef = useRef(save);
  const temporary = useRef<Partial<Record<PilotId, Save>>>({});
  const [saveNotice, setSaveNotice] = useState('');
  const [parentView,setParentView] = useState({id:activePilot,save,version:0});
  const parentRef = useRef(parentView);
  const parentUnlocked = useRef(false);
  const restoreParentEntrance = useRef(false);
  function refreshParent(id:PilotId, current:Save, rebind:boolean) {
    const view={id,save:current,version:parentRef.current.version+Number(rebind)};
    parentRef.current=view;
    setParentView(view);
  }
  const [screen, setScreen] = useState<Screen>('title');
  const [turnReminder,setReminder]=useState(turnReminderEnabled);
  const [energyCheck,setEnergyCheck]=useState<{form:CogForm;settings:CheckSettings;voice:boolean}>();
  const [energySkip,setEnergySkip]=useState<Partial<Record<PilotId,{epoch:number;day:string}>>>({});
  const [,setEnergyClock]=useState(0);
  const [numeralPractice, setNumeralPractice] = useState<{index: number; lesson: FrozenLesson}>();
  const [kotobaPractice, setKotobaPractice] = useState<{mode:'comms'|'read';index:number;lesson:FrozenLesson}>();
  const fiveDone=(screen==='numeral-practice'&&numeralPractice?.index===5) ||
    (screen==='kotoba-practice'&&kotobaPractice?.index===5);
  const timingPlay=!fiveDone&&['mission','sugoroku','pilot','test','wanted','titan','hangar','practice','cognitive','numeral-practice',
    'kotoba-practice','spatial-practice','share-practice','story-practice','gridmap-practice','tier2-practice'].includes(screen);
  useEffect(()=>{
    if(timingPlay) return trackPlayTime(activePilot);
  },[activePilot,timingPlay]);
  const [showGiantNeed, setShowGiantNeed] = useState(false);
  // The second half of the current robot battle. The screen stays the robot
  // battle's own, so its one exit still owns the receipt and the reward.
  const [giantRun, setGiantRun] = useState<{card:number; awakening:Awakening; setup:GiantSetup; wanted?:WantedProgress; lost?:boolean}>();
  const [titanRun,setTitanRun] = useState<{id:TitanId; practice:boolean; serial:number}>();
  const battleLosses = useRef<Record<string,number>>({});
  const giantPaid = useRef(false);
  const liveScreen = useRef<Screen>('title');
  const [replayFrom,setReplayFrom]=useState<WorldId>();
  const [mapTour,setMapTour]=useState<JourneyTour>('day');
  const [restTour,setRestTour]=useState<JourneyTour>('day');
  // A failed checkpoint never leaves its animation running. Keep the precise
  // next snapshot (including any chosen die), not a callback that rolls again.
  const retryPoint = useRef<{before:Save; next:Save}>(undefined);
  const [spatialKind,setSpatialKind]=useState<SpatialKind>('bridge');
  const content = useRef<HTMLElement>(null);
  const [card, setCard] = useState<number>();
  // Refresh the window and the picker together at midnight.
  const [,refresh] = useState(0);
  const today = dayKey();
  useEffect(() => {
    const next = new Date();
    next.setHours(24,0,0,0);
    const timer = setTimeout(() => refresh(n => n+1), +next - Date.now() + 100);
    return () => clearTimeout(timer);
  }, [today]);
  const [pose, setPose] = useState(0);
  const [tier2Kind,setTier2Kind]=useState<Tier2Kind>('balance');
  const [expandedParts, setExpandedParts] = useState<Category>();
  const [partNotice,setPartNotice]=useState(false);
  const [category, setCategory] = useState<Category | 'emblem'>('head');
  const [guide, setGuide] = useState('');
  const [mission, setMission] = useState<{ arena: Arena; mode: Mode; questions: Question[]; id: number; variant: number; trip?: Station; sugoroku?: true; journeyRide?: JourneyRide; learningSession?:string; chosenGlyph?:string; circuit?:number }>();
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<Pick<SugorokuReward, 'fullMovie' | 'drops' | 'ownedBefore' | 'card'>>();
  const [movie, setMovie] = useState({ gallery: false, run: 0 });
  const [capsuleIndex, setCapsuleIndex] = useState(0);
  const capsuleCursor = useRef(0);
  const capsuleEquipped = useRef(false);
  function setRewardCursor(index: number) {
    capsuleCursor.current=index;
    capsuleEquipped.current=false;
    setCapsuleIndex(index);
  }
  const [systemReduced, setSystemReduced] = useState(false);
  const energy = useRef(0);
  const composeSupport = useRef({misses:0, next:false});
  const cognitiveBack = useRef<'numbers'|'letters'|'brain'>('brain');
  const serial = useRef(0);
  const completed = useRef(false);
  const enteringWanted=useRef(false);
  const studySession=useRef('launch');
  const currentStudyOffer=useRef<{key:string;offer:ReturnType<typeof studyOffer>;lastRevision:number} | undefined>(undefined);
  const answeredStudy=useRef('');
  const renderedStudySession=studySession.current;
  const studySequence=useRef(0);
  function newStudySession() {
    studySequence.current++;
    return 'flight:'+Date.now().toString(36)+':'+studySequence.current.toString(36);
  }

  const isCurrentPilot = () => owner.current.id === activePilot && owner.current.epoch === pilotEpoch;
  function update(change: (previous: Save) => Save, durable = false) {
    // Old timer closures cannot write even after a fast A→B→A change.
    if (!isCurrentPilot() || retryPoint.current || liveScreen.current==='parent') return saveRef.current;
    const requested=settlePracticeFocus(saveRef.current,change(saveRef.current),activePilot);
    // An unrelated action (notably a dedicated exercise) must not prepare
    // or rewrite a suspended Board. A launch explicitly prepares a resume.
    const changed = requested.sugoroku===saveRef.current.sugoroku && liveScreen.current!=='sugoroku'
      ? prepareCognitiveFoundation(requested) : prepareBoardStudy(prepareCognitiveFoundation(requested));
    if (changed === saveRef.current) return changed;
    let current = changed.robot === saveRef.current.robot ? changed : collect(changed);
    const result=slots.commit(activePilot,current);
    setSaveNotice(saveMessage(result));
    if ('saved' in result) {
      current=result.saved;
      delete temporary.current[activePilot];
    } else {
      // Don't pay, show a new world, or erase the gate until the same slot
      // contains the whole transaction. The existing control remains retryable.
      if (durable) return saveRef.current;
      const before=saveRef.current;
      const riding=liveScreen.current==='sugoroku' && before.sugoroku?.journeyRide?.eventVersion===1 &&
        before.sugoroku!==current.sugoroku;
      const spentStar=liveScreen.current==='pilot' && before.sugorokuReward?.rideStar &&
        !current.sugorokuReward?.rideStar;
      if (riding || spentStar) {
        retryPoint.current={before,next:current};
        go('board-retry');
        return before;
      }
      temporary.current[activePilot]=current;
    }
    saveRef.current = current;
    setSave(current);
    return current;
  }

  function showPilot(id:PilotId, next:Save, playAnnouncement:boolean) {
    // Invalidate listeners before stopping shared audio or mounting another
    // pilot's view. Nothing in one pilot's pending UI is handed to the other.
    const epoch=owner.current.epoch+1;
    owner.current={id,epoch};
    saveRef.current=next;
    sound.stop();
    sound.configure(next);
    if (playAnnouncement && next.sound) {
      sound.unlock();
      sound.music('base');
      sound.say(pilotLines.switch(id));
    }
    setReplayFrom(undefined);
    setMapTour('day');
    setRestTour('day');
    setActivePilot(id);
    setPilotEpoch(epoch);
    setSave(next);
    setMission(undefined);
    setResult(undefined);
    setIndex(0);
    setPose(0);
    setCard(undefined);
    setCategory('head');
    setExpandedParts(undefined);
    setMovie(previous => ({gallery:false,run:previous.run+1}));
    setRewardCursor(0);
    energy.current=0;
    completed.current=false;
    cognitiveBack.current='brain';
    composeSupport.current={misses:0,next:false};
    setGuide('');
  }

  // Family cloud: another iPad's progress replaces a pilot only when it is
  // calm (not being played, or the title / home of the active pilot), through
  // the same CAS session as every game write.
  useEffect(()=>{
    bindKaiserCloud({
      safe: id => !temporary.current[id] && !retryPoint.current &&
        (id!==owner.current.id || liveScreen.current==='title' || liveScreen.current==='home'),
      apply: (id, merged, token) => {
        if (localStorage.getItem(pilotSaveKey(id))!==token) return false;
        slots.read(id);
        const result=slots.commit(id,merged);
        if (!('saved' in result)) return false;
        // Through the normal reader, exactly like a reload would open it.
        if (id===owner.current.id) { saveRef.current=slots.read(id); setSave(saveRef.current); }
        return true;
      },
    });
    return kaiserCloud.listen();
  },[slots]);
  const calmScreen = screen==='title' || screen==='home';
  useEffect(()=>{ if (calmScreen) { void kaiserCloud.syncAll('home'); calmForUpdate(); } },[calmScreen]);
  useEffect(()=>{
    if(screen!=='home')return;
    let timer:ReturnType<typeof setTimeout>;
    const tick=()=>{
      clearTimeout(timer);
      const now=Date.now();
      setEnergyClock(now);
      timer=setTimeout(tick,60000-now%60000);
    };
    tick();
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick)};
  },[screen]);
  const resetEpoch=save.familyResetV102??0;
  const localSkip=energySkip[activePilot];
  const skipped=localSkip?.epoch===resetEpoch?localSkip.day:skippedEnergyCheck(activePilot,resetEpoch);
  const offered=screen==='home'?energyCheckOffer(save,skipped):undefined;
  function declineEnergyCheck() {
    const day=energyCheckDate().day;
    skipEnergyCheck(activePilot,resetEpoch,day);
    setEnergySkip(value=>({...value,[activePilot]:{epoch:resetEpoch,day}}));
  }
  function beginEnergyCheck() {
    if(!isCurrentPilot()||liveScreen.current!=='home')return;
    const current=saveRef.current,form=energyCheckOffer(current,skipped);
    if(!form)return;
    const skills=current.learningEngineV1?.skills;
    const rank=(...keys:string[])=>Math.max(1,...keys.map(k=>skills?.[k]?.recommended??1));
    sound.unlock();
    setEnergyCheck({form,voice:current.sound&&current.voice,settings:{
      memory:rank('memory'),rule:rank('pattern','balance'),space:rank('camera','turntable','fold'),
      number:rank('count','complement'),sound:rank('mora'),
    }});
    go('energy-check');
  }
  function finishEnergyCheck(probe:CogProbe) {
    if(!isCurrentPilot()||liveScreen.current!=='energy-check')return false;
    const before=saveRef.current;
    if(before.energyCheckV1?.day===probe.day)return true;
    const epoch=before.familyResetV102??0;
    const completed=slots.commit(activePilot,grantGiantTicket({...before,
      energyCheckV1:{day:probe.day,cycle:(before.energyCheckV1?.cycle??0)+1}}));
    setSaveNotice(saveMessage(completed));
    if(!('saved' in completed))return false;
    delete temporary.current[activePilot];
    saveRef.current=completed.saved;setSave(completed.saved);
    queueCogProbe(activePilot,epoch,probe);
    return true;
  }
  const newVersion = useSyncExternalStore(subscribeUpdate,updateReady);
  const pickPilot = (id:PilotId) => { if (id!==activePilot) beforePlay(id,()=>changePilot(id)); };

  function changePilot(id:PilotId, fromResult=false) {
    if (!isCurrentPilot() || liveScreen.current!==screen || id===activePilot ||
        !(screen==='title'||screen==='home'||fromResult&&(fiveDone||screen==='finish'||screen==='journey-gate'))) return;
    if(fromResult) go('home');
    const next=temporary.current[id] ?? slots.read(id);
    const remembered=selectPilot(id);
    setSaveNotice(remembered && !temporary.current[id] ? '' : 'きろくを ほぞん できないよ');
    showPilot(id,next,true);
  }

  function parentIsCurrent() {
    const view=parentRef.current;
    return isCurrentPilot() && screen==='parent' && liveScreen.current===screen &&
      parentView.version===view.version && parentView.id===view.id;
  }

  function peekPilot(id:PilotId):Save {
    if (!parentIsCurrent() || !parentUnlocked.current) return newPilotSave(id);
    if (id===activePilot) return saveRef.current;
    if (id===parentRef.current.id) return parentRef.current.save;
    return temporary.current[id] ?? slots.peek(id);
  }

  function inspectPilot(id:PilotId) {
    if (!parentIsCurrent() || !parentUnlocked.current || id===parentRef.current.id) return;
    // Only a deliberate selection binds the sibling's new editing snapshot.
    // The group summary cannot give an old callback a fresh write baseline.
    refreshParent(id,id===activePilot ? saveRef.current : temporary.current[id] ?? slots.read(id),true);
  }

  function updateInspectedPilot(change:(previous:Save)=>Save, isolated=false) {
    const view=parentRef.current;
    if (!parentIsCurrent() || !parentUnlocked.current) return parentView.save;
    const before=view.id===activePilot ? saveRef.current : view.save;
    const changed=change(before);
    if (changed===before) return before;
    // Next-ride and practice requests are not settings for the current Board.
    const synced=!isolated && changed.progressSettings!==before.progressSettings
      ? syncSugorokuProgress(changed) : changed;
    const result=slots.commit(view.id,synced.robot===before.robot ? synced : collect(synced));
    if ('error' in result) {
      setSaveNotice(saveMessage(result));
      return before; // Never show failed settings as applied, even in memory.
    }
    const next=result.saved;
    delete temporary.current[view.id];
    if (view.id===activePilot) { saveRef.current=next; setSave(next); }
    if (!temporary.current[activePilot]) setSaveNotice(saveMessage(result));
    refreshParent(view.id,next,false);
    return next;
  }

  function editFocus(id:PilotId, kind?:Question['kind'], level?:ProgressLevel):boolean {
    if (!parentIsCurrent() || !parentUnlocked.current || id!==parentRef.current.id) return false;
    const before=parentRef.current.save;
    const next=updateInspectedPilot(s=>kind===undefined ? cancelFocus(s,id)
      : level===undefined ? s : reserveFocus(s,id,kind,level),true);
    return next!==before;
  }

  function resetOnDevice(id:PilotId):boolean {
    if (!parentIsCurrent() || !parentUnlocked.current || id!==parentRef.current.id) return false;
    // No apparent success if the previous slot was not actually replaced.
    const result=slots.resetCommit(id);
    if ('error' in result) {
      setSaveNotice(saveMessage(result));
      return false;
    }
    const fresh=result.saved;
    delete temporary.current[id];
    if (!temporary.current[activePilot]) setSaveNotice('');
    if (id===activePilot) showPilot(id,fresh,false);
    refreshParent(id,fresh,true);
    return true;
  }

  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0;
    if (screen==='home' && restoreParentEntrance.current) {
      restoreParentEntrance.current=false;
      content.current?.parentElement?.querySelector<HTMLButtonElement>('.topbar .gear')?.focus();
    }
  }, [screen, index, pilotEpoch]);
  useEffect(() => {
    sound.configure(save);
  }, [save.sound, save.voice, save.bgm, save.se, save.bgmOn, save.seOn]);
  useEffect(() => sound.listen(), []);

  useEffect(() => {
    const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!preference) return;
    const sync = () => setSystemReduced(preference.matches);
    sync();
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);

  function speak(text: string, enqueue = false) {
    if (!isCurrentPilot()) return;
    setGuide(text);
    sound.say(text, enqueue);
  }

  function go(destination: Screen, announcement = '', boss = false, arena = mission?.arena) {
    if (!isCurrentPilot() || (liveScreen.current==='parent' && screen!=='parent')) return;
    if (destination==='parent' || liveScreen.current==='parent') parentUnlocked.current=false;
    if (liveScreen.current==='parent' && destination==='home') restoreParentEntrance.current=true;
    if(destination!=='wanted')enteringWanted.current=false;
    if(destination!=='hangar')setExpandedParts(undefined);
    if (destination !== 'capsule' && destination !== 'saved-gift') sound.stopVoice();
    sound.stopLaser();
    // Theater starts its one-shot on mount using the same clock as the 3D cues.
    if (destination !== 'theater' && destination !== 'parent') {
      const battle = destination === 'mission' || destination === 'pilot' || destination === 'wanted' || destination === 'titan';
      const track = battle && (boss || arena === 'dark-orbit') ? 'boss'
        : destination === 'pilot' || destination === 'wanted' || destination === 'titan' ? 'pilot'
        : destination === 'mission' || destination === 'test' ? 'belt'
        : destination === 'capsule' || destination === 'saved-gift' || destination === 'book' ? 'capsule' : 'base';
      sound.music(track, { stage: arena });
    }
    if (destination !== 'mission' && destination !== 'theater' && destination !== 'parent') sound.effect('small');
    setPose(0);
    setCard(undefined);
    setGiantRun(undefined);
    setShowGiantNeed(false);
    if (destination === 'parent') refreshParent(activePilot,saveRef.current,true);
    if(destination==='cognitive'||destination.endsWith('-practice'))studySession.current=newStudySession();
    liveScreen.current=destination;
    setScreen(destination);
    if (announcement) speak(announcement);
    else setGuide('');
  }

  function openDock(_current = saveRef.current) {
    go('dock', 'きょうは ここまで、また あそぼうね！');
  }

  function openTheater(gallery: boolean) {
    setMovie(previous => ({ gallery, run: previous.run + 1 }));
    go('theater', '', !gallery && !!mission?.trip?.boss, gallery ? stageFor(saveRef.current) : mission?.arena);
  }

  function start(mode: Mode, glyph?: string, replay = false, distance?: number, circuit?:number) {
    const current = saveRef.current.day === dayKey() ? saveRef.current : update(withToday);
    if (dailyLimitReached(current)) {
      openDock(current);
      return;
    }
    if (distance === rivalStage.distance && !rivalUnlocked(current)) return;
    if(mode==='patrol' && distance!==undefined && distance!==rivalStage.distance &&
      !routeAllows(distance,current.distance,current.progressSettings)) return;
    const trip = mode !== 'patrol' ? undefined
      : distance === rivalStage.distance ? rivalStage : station(distance ?? routeLimit(current.distance,current.progressSettings));
    const line = trip?.line ?? station(current.distance).line;
    const questions = createMission(mode, {...current, smallStepV133:true, numeralDots: foundationMode(current.foundationV1,activePilot,'numbers')!=='off',
      traceNamePriority:activePilot!=='ao'||foundationMode(current.foundationV1,activePilot,'kana')==='off'}, current.plays, Math.random, line, trip?.boss);
    if (glyph) {
      const prompt = lines.trace(glyph);
      const existing = questions.findIndex(question => !isCognitive(question) && !isSpatial(question) && !isShare(question) && !isGridMap(question) && !isStory(question) && question.value === glyph);
      if (existing >= 0) [questions[0], questions[existing]] = [questions[existing], questions[0]];
      else questions[0] = { kind: 'trace', value: glyph, prompt, voice: prompt };
    }
    // ひらめき answers are strings or shape keys: never prefetch number feedback for them.
    sound.prefetch([...questions.map(missionVoice),
      ...questions.flatMap(question => isBrain(question) ? brainVoices(question)
        : typeof question.value === 'number' ? [numberFeedback(question.value)] : [])]);
    const arena = stageFor(current, trip);
    update(previous => noteParentAnalyticsDay(visit(previous, arena),activePilot));
    setMission({ arena, mode, questions, id: ++serial.current, trip, chosenGlyph:glyph, circuit, learningSession:newStudySession(), variant: trip?.enemy ?? [2,4,6,8][current.plays % 4] });
    setIndex(0);
    energy.current = 0;
    completed.current = false;
    const label = mode === 'brain' ? brainLabel : mode === 'scan' ? brainMenu.scan.label : isBrainKind(mode) ? brainMenu[menuOf(mode)].label : '';
    go('mission',label && !replay && !voiceOwnsPrompt(questions[0]) ? lines.label(label) : '',trip?.boss,arena);
    sound.effect(replay ? 'launch' : 'charge');
  }

  function showSugorokuReward(reward: SugorokuReward) {
    if (!isCurrentPilot() || (reward.journeyRide && reward.journeyRide.owner!==activePilot)) return;
    const trip = visualSugorokuBoss(reward);
    const arena = arenaFor(reward);
    sound.prefetch([sugorokuLines.complete]);
    setMission({ arena, mode:'patrol', questions:[], id:++serial.current, trip, variant:trip.enemy, sugoroku:true, journeyRide:reward.journeyRide });
    setRewardCursor(reward.capsuleIndex);
    setResult({ fullMovie:reward.fullMovie, drops:reward.drops, ownedBefore:reward.ownedBefore, card:reward.card });
    if (reward.phase === 'theater') setMovie(previous => ({ gallery:false, run:previous.run+1 }));
    // v9.1–9.6 persisted an empty tray after battle. Honor an already
    // exchanged one; otherwise settle it once, without showing a picker.
    if (reward.phase==='patrol-rewards') {
      if (reward.receipt==='used') { if (!closePaidPatrol()) go('journey-retry'); return; }
      const next=update(s=>openPatrolCapsule(s,activePilot),true);
      if (next.sugorokuReward?.phase!=='capsule') { go('journey-retry');return; }
      setResult(next.sugorokuReward);
      go('capsule');
      return;
    }
    go(reward.phase,'',true,arena);
  }

  function openAdventureMap() {
    const current=saveRef.current;
    const ticket=(current.sugorokuReward??current.sugoroku)?.journeyRide??current.journeyV1?.pendingGate;
    setMapTour(ticket?.tour??'day');
    setReplayFrom(undefined);
    go('adventure-map','ぼうけん ちず！');
  }

  function switchTour() {
    const current=saveRef.current;
    if (!isCurrentPilot() || liveScreen.current!=='adventure-map' || screen!==liveScreen.current ||
      current.sugoroku || current.sugorokuReward || current.journeyV1?.pendingGate || !isNightUnlocked(current)) return;
    const next=mapTour==='day'?'night':'day';
    setMapTour(next);
    setReplayFrom(undefined);
    go('adventure-map',next==='night'?'ほしぞらごう！':'ぼうけん ちず！');
  }

  function openGateReplay(from:WorldId) {
    if (!isCurrentPilot() || liveScreen.current!=='adventure-map' || screen!==liveScreen.current ||
        saveRef.current.sugoroku || !replayGate(saveRef.current,activePilot,from,mapTour)) return;
    setReplayFrom(from);
    go('gate-replay');
  }

  function startSugoroku() { requestRide(); }

  function requestRide(requested?:WorldId,tour:JourneyTour='day') {
    if (!isCurrentPilot() || liveScreen.current!==screen) return;
    const current = saveRef.current;
    if (current.journeyReadOnly || (current.journeyV1 && current.journeyV1.owner!==activePilot)) {
      setSaveNotice('おうちの ひとと よみなおしてね');
      return;
    }
    // Neither the daily cap nor a new day may hide an already-paid receipt
    // or a gate. The gate never pays out and can survive a full app restart.
    if (current.sugorokuReward) { showSugorokuReward(current.sugorokuReward); return; }
    if (current.journeyV1?.pendingGate) { go('journey-gate'); return; }
    if (dailyLimitReached(current)) { openDock(current); return; }
    if (requested && (screen!=='adventure-map' || current.sugoroku)) return;
    launchBoard(withToday(current),requested,tour);
  }

  function launchBoard(ready:Save,requested?:WorldId,tour:JourneyTour='day') {
    if (ready.sugoroku?.journeyRide && ready.sugoroku.journeyRide.owner!==activePilot) return;
    const launched = ready.sugoroku
      ? upgradeSugorokuDeck(commitSugorokuAnswer(syncSugorokuProgress(ready)))
      : startJourney(ready,activePilot,Math.random,requested,tour);
    if (!launched.sugoroku) return;
    const next=noteParentAnalyticsDay(prepareBoardStudy(launched),activePilot);
    const before=saveRef.current;
    const resumed=update(() => next, !ready.sugoroku || !!ready.sugoroku.journeyRide?.eventVersion);
    const run=resumed.sugoroku;
    if (!run || (next!==before && resumed===before)) {
      // The eye-break countdown fires only once. Leave the frontier
      // available from home, not behind a frozen zero-second timer.
      if (screen==='journey-break' || screen==='break') go('home');
      return;
    }
    const deck = questionsForSugoroku(run);
    sound.prefetch([...(run.board.v===3 ? [...diceClipTexts, ...Object.values(eventCalls)] : []), ...Object.values(sugorokuLines), ...diceTexts, ...deck.flatMap(q => isStory(q) ? [...q.lines] : [missionVoice(q)]),
      ...deck.flatMap(q => isCognitive(q) ? cognitiveVoices[q.kind]()
        : isStory(q) ? [] : (isGridMap(q)||isTier2(q)) ? [q.hint,q.win] : isShare(q) ? shareVoices() : isSpatial(q) ? [q.hint,q.win] : isBrain(q) ? brainVoices(q) : typeof q.value === 'number' ? [numberFeedback(q.value)] : [])]);
    // On a moving checkpoint the first counted beat owns the voice bus.
    const counting=run.board.v===3 && run.board.phase==='moving';
    go('sugoroku', counting ? '' : pilotLines.launch(activePilot) + ' ' + sugorokuLines.launch, false, arenaFor(run));
  }

  function closeGate(gate:PendingGate, depart:boolean) {
    const before = saveRef.current;
    if (!isCurrentPilot() || screen!=='journey-gate' || liveScreen.current!==screen) return;
    const acknowledged = acknowledgeParentAnalyticsGate(before,activePilot,gate);
    if (acknowledged===before) return;
    const ready = withToday(acknowledged);
    // An old timetable or an adult's fixed ride may disagree with the
    // revealed destination. Never put the child on an unexpected train.
    const tour=depart ? connection(gate,ready) : undefined;
    // The last crescent opens the completed atlas, not another paid run.
    if (tour && gate.kind==='finale' && gate.tour==='night') {
      if (update(()=>ready,true)===before) return;
      setMapTour('night');
      setReplayFrom(undefined);
      go('adventure-map','ほしぞらごう！');
      return;
    }
    const rest = ready.limit!==0 && ready.eyeBreak;
    const capped = dailyLimitReached(ready);
    // The usual next tap writes both the acknowledgement and the new ride,
    // not an intermediate state that could lose either on a failed write.
    if (tour && !rest && !capped) { launchBoard(ready,undefined,tour); return; }
    if (update(() => ready,true)===before) return;
    if (!tour) go('home','きちへ おかえり！');
    else if (capped) openDock(ready);
    else {
      setRestTour(tour);
      go('journey-break','まどの そとの とおくを みて、5 かぞえよう！');
    }
  }

  function retryCheckpoint() {
    const point=retryPoint.current;
    if (!isCurrentPilot() || !point || point.before!==saveRef.current || liveScreen.current!=='board-retry') return;
    retryPoint.current=undefined;
    const next=update(()=>commitSugorokuAnswer(point.next),true);
    if (next===point.before) { retryPoint.current=point; return; }
    if (next.sugoroku) go('sugoroku','',false,arenaFor(next.sugoroku));
    else if (next.sugorokuReward) showSugorokuReward(next.sugorokuReward);
  }

  function dispatchSugoroku(expected:NonNullable<Save['sugoroku']>, action: BoardAction) {
    if (!isCurrentPilot() || liveScreen.current!=='sugoroku') return false;
    const before=saveRef.current;
    const next=update(previous => {
      const run = previous.sugoroku;
      if (!run || !sameBoard(run,expected) || run.pending || run.board!==expected.board) return previous;
      const board = boardReducer(run.board, action);
      return board === run.board ? previous : { ...previous, sugoroku:{ ...run, board,
        diceOrigin:diceOrigin(action.type === 'roll' ? run.board.pos : run.diceOrigin, board) } };
    });
    return before.sugoroku?.board!==next.sugoroku?.board;
  }

  function boardGateChange(expected:BoardRunKey,ordinal:number,gate:StudyGateState) {
    update(s=>{
      const run=s.sugoroku;
      if(!run?.study||!sameBoard(run,expected)||run.board.solved!==ordinal||run.pending||run.board.phase!=='question')return s;
      const question=offeredBoardQuestion(s,run);
      if(!question||gate.revision<run.study.revision)return s;
      const next=updateStudyAttempt(s,activePilot,boardStudyId(run,ordinal),question,gate,
        {level:run.study.level,guide:run.study.guide,stage:run.study.guide});
      if(run.study.revision===gate.revision||gate.practiceOnly)return next;
      const candidate={...run,study:{...run.study,revision:gate.revision}};
      const revised=offeredBoardQuestion(s,candidate);
      if(!revised||learningFact(revised)===learningFact(question))return {...next,sugoroku:candidate};
      return {...next,sugoroku:{...candidate,spatialInput:undefined,shareInput:undefined,gridMapInput:undefined,storyInput:undefined,
        tier2Input:undefined,mazeProgress:undefined,turntableAngle:undefined,cognitiveAssisted:undefined}};
    });
  }

  function recordSugorokuAnswer(expected: BoardRunKey, index: number, slotId:BoardSlotId|undefined, first: boolean, charge: 1 | 2 | 4, slips = 0, eligible?: boolean, foundation?: FoundationResult) {
    if (screen!=='sugoroku' || liveScreen.current!==screen) return;
    update(previous => {
      const run = previous.sugoroku;
      if (!run || !sameBoard(run,expected) || run.pending || run.board.phase !== 'question' || run.board.solved !== index ||
        currentBoardChallenge(run.board)?.slotId!==slotId) return previous;
      const lesson=foundation&&frozenFoundation(previous,'board',boardFoundationId(run));
      const kotoba=lesson && lesson.plan.kind==='kotoba';
      if(run.spatialVersion&&run.spatialVersion>=3) {
        const q=offeredBoardQuestion(previous,run);
        if((q?.kind==='share'&&!shareInputSolved(q,run.shareInput))||
          (q?.kind==='gridMap'&&!gridMapInputSolved(q,run.gridMapInput))||
          (q?.kind==='story'&&!kotoba&&!storyInputSolved(q,run.storyInput))||
          (isTier2(q)&&!tier2Solved(q,run.tier2Input)))return previous;
        if(q?.kind==='story'&&!kotoba)eligible=eligible===true&&previous.sound&&previous.voice&&run.storyInput?.exposure==='heard';
      }
      let state=previous;
      let proof:PatrolProof|undefined;
      const q=offeredBoardQuestion(previous,run);
      if(foundation){
        if(!lesson)return previous;
        state=settleFoundation(previous,activePilot,lesson,boardStudySession(run),foundation);
        first=false;
        eligible=false;
      } else if(run.learningVersion&&q){
        const id=boardStudyId(run,index),g=stateForStudy(previous,id);
        // An ear-only kana answered after muting is practice, as in a patrol.
        const heard=q.kind!=='read'||q.support||previous.sound&&previous.voice;
        const qualified=eligible!==false&&heard&&!learningAttempt(previous.learningEngineV1,id)?.practiceOnly;
        // Only the accepted answer is observed. The pending animation,
        // resume, advance and Board settlement must not count it again.
        state=commitStudy(previous,activePilot,id,boardStudySession(run),q,first,qualified,
          run.study?.level,run.study?.fixed,g.assisted||!!slips,undefined,{
            source:'board',guide:run.study?.guide,level:questionLevel(q,run.profile.progressSettings),
            reasons:studyReasons(g,slips,!qualified,q.kind==='story' && !!run.storyInput?.replayed),
          });
        proof=patrolProof(previous,state,run,q,first,slips);
        first=first&&!g.assisted&&!g.misses&&qualified;
        charge=first?charge:1;
      }
      return { ...state, sugoroku:{ ...run, moraVersion:2, pending:{ index, first, charge, slips, ...(kotoba?{kotoba:true as const}:{}), ...(proof?{proof}:{}), ...(slotId ? {slotId} : {}), ...(eligible === undefined ? {} : {eligible}) } } };
    });
  }

  function advanceSugorokuAnswer(expected: BoardRunKey, index: number, slotId:BoardSlotId|undefined) {
    update(previous => {
      const before=previous.sugoroku;
      if(before?.pending?.index!==index || before.pending.slotId!==slotId || !sameBoard(before,expected)) return previous;
      const next=commitSugorokuAnswer(syncSugorokuProgress(previous));
      return next.sugoroku?.board.solved===index+1 ? applyKaiserFoundationCommands(next,activePilot) : next;
    });
  }

  function updateBoardMaze(expected:BoardRunKey, index:number, progress:MazeProgress) {
    update(previous => {
      const run=previous.sugoroku;
      if(!run || !sameBoard(run,expected) || run.board.solved!==index) return previous;
      const next=storeSugorokuMaze(run,progress);
      return next===run ? previous : {...previous,sugoroku:next};
    });
  }

  function updateBoardSpatial(expected:BoardRunKey,index:number,progress:SpatialInput) {
    update(previous=>{
      const run=previous.sugoroku;
      if(!run || !sameBoard(run,expected) || run.board.solved!==index) return previous;
      const next=storeSugorokuSpatial(run,progress);
      return next===run?previous:{...previous,sugoroku:next};
    });
  }

  function updateBoardShare(expected:BoardRunKey,index:number,progress:ShareInput) {
    update(previous=>{
      const run=previous.sugoroku;
      if(!run||!sameBoard(run,expected)||run.board.solved!==index)return previous;
      const next=storeSugorokuShare(run,progress);
      return next===run?previous:{...previous,sugoroku:next};
    });
  }

  function updateBoardGridMap(expected:BoardRunKey,index:number,progress:GridMapInput) {
    update(previous=>{
      const run=previous.sugoroku;
      if(!run||!sameBoard(run,expected)||run.board.solved!==index)return previous;
      const next=storeSugorokuGridMap(run,progress);
      return next===run?previous:{...previous,sugoroku:next};
    });
  }

  function updateBoardTier2(expected:BoardRunKey,index:number,input:Tier2Input) {
    update(previous=>{
      const run=previous.sugoroku;
      if(!run||!sameBoard(run,expected)||run.board.solved!==index)return previous;
      const next=storeSugorokuTier2(run,input);
      return next===run?previous:{...previous,sugoroku:next};
    });
  }

  function updateBoardStory(expected:BoardRunKey,index:number,input:StoryInput) {
    update(previous=>{
      const run=previous.sugoroku;
      if(!run||!sameBoard(run,expected)||run.board.solved!==index)return previous;
      const progress=input.exposure==='heard'&&(!previous.sound||!previous.voice)?{...input,exposure:'visual' as const}:input;
      const next=storeSugorokuStory(run,progress);
      return next===run?previous:{...previous,sugoroku:next};
    });
  }

  function turnBoard(expected:BoardRunKey, index:number, angle:BoardAngle) {
    update(previous=>{
      const run=previous.sugoroku;
      if(!run || !sameBoard(run,expected) || run.pending || run.board.solved!==index ||
        currentBoardChallenge(run.board)?.slotId!=='final-scan' || !isBoardAngle(angle) ||
        run.turntableAngle===angle) return previous;
      return {...previous,sugoroku:{...run,turntableAngle:angle}};
    });
  }

  function finishSugorokuBoard(expected:BoardRunKey) {
    if (!isCurrentPilot() || liveScreen.current!=='sugoroku' ||
        (expected.journeyRide && expected.journeyRide.owner!==activePilot)) return;
    if (saveRef.current.sugorokuReward) return;
    const next = update(previous => previous.sugoroku && sameBoard(previous.sugoroku,expected)
      ? completeSugoroku(previous) : previous, true);
    if (next.sugorokuReward) showSugorokuReward(next.sugorokuReward);
    else if (dailyLimitReached(next)) openDock(next);
  }

  function ownsReceipt(reward?:SugorokuReward) {
    return isCurrentPilot() && liveScreen.current===screen && mission?.sugoroku && mission.id===serial.current && !!reward &&
      (!reward.journeyRide || reward.journeyRide.owner===activePilot) && sameRide(mission.journeyRide,reward.journeyRide);
  }

  function moveSugorokuReward(phase: SugorokuReward['phase'], capsuleIndex?: number) {
    const before = saveRef.current;
    const reward=before.sugorokuReward;
    if(!reward || !ownsReceipt(reward) || (screen!=='journey-retry' && reward.phase!==screen)) return false;
    const nextSave=update(previous=>{
      const fresh=reward.qualityTier!==undefined&&phase==='pilot'&&reward.phase==='theater';
      const amount=fresh?progression(previous).boost:0;
      const next=fresh?consumeBoost(previous):previous;
      return {...next,sugorokuReward:{...reward,phase,capsuleIndex:capsuleIndex??reward.capsuleIndex,
        rideStar:phase==='pilot'?reward.rideStar:undefined,
        boost:fresh?{charge:amount,weakBonus:amount===2}:phase==='pilot'?reward.boost:undefined,
        wantedBossId:fresh?wantedTarget(previous.wanted)?.id??0:reward.wantedBossId}};
    },true);
    if(nextSave!==before) return true;
    // Neither the movie timer nor Pilot's exit button can fire a second
    // time. Retry the same transaction without replaying either scene.
    go('journey-retry');
    return false;
  }

  function closePaidPatrol():boolean {
    const next=update(s=>migrateIdleJourney({...s,sugorokuReward:undefined}),true);
    if (next.sugorokuReward) return false;
    capsuleCursor.current=-1;
    if (next.journeyV1?.pendingGate) go('journey-gate');
    else go('finish','ミッション クリア！');
    return true;
  }

  // The visible outcome may animate for a moment, but a reload after
  // a KO or escape must resume the capsule, not restart that battle.
  function latchBattleEnd() {
    const r=saveRef.current.sugorokuReward;
    if (r?.phase!=='pilot' || r.qualityTier===undefined || r.receipt==='used' ||
        screen!=='pilot' || !ownsReceipt(r)) return;
    update(s=>openPatrolCapsule(s,activePilot),true);
  }

  function advanceReceipt() {
    const reward=saveRef.current.sugorokuReward;
    if (!reward || !ownsReceipt(reward)) return;
    if (reward.phase==='theater') {
      if (moveSugorokuReward('pilot')) go('pilot','そうじゅう スタート！',mission?.trip?.boss);
      return;
    }
    if (screen!=='pilot' && screen!=='journey-retry') return;
    if (reward.qualityTier===undefined) {
      // A pre-v9.1 queue is already paid, possibly with several items.
      if (reward.phase==='pilot' && moveSugorokuReward('capsule',0)) go('capsule');
      return;
    }
    if (reward.receipt==='used') {
      if (!closePaidPatrol()) go('journey-retry');
      return;
    }
    // A skip has no final combat frame. It closes the same completed
    // patrol; a failed durable write has a retry, never a second prize.
    const paid=reward.phase==='capsule'?reward:
      update(s=>openPatrolCapsule(s,activePilot),true).sugorokuReward;
    if (paid?.phase!=='capsule') {go('journey-retry');return;}
    setResult(paid);
    setRewardCursor(0);
    go('capsule');
  }

  function updatePatrolBattle(wanted?:WantedProgress,boost?:PatrolBoost,spentStar=false) {
    update(previous=>{
      const reward=previous.sugorokuReward;
      if (screen==='pilot' && mission?.sugoroku && (!ownsReceipt(reward) || reward?.phase!=='pilot')) return previous;
      if (spentStar && (!reward?.rideStar || reward.phase!=='pilot' || !ownsReceipt(reward))) return previous;
      // Wanted medals still track a real victory. It no longer issues tickets.
      const next=wanted?{...previous,wanted}:previous;
      if (reward?.qualityTier!==undefined && reward.phase==='pilot' && screen==='pilot' && mission?.sugoroku && boost) {
        return {...next,sugorokuReward:{...reward,boost,...(spentStar?{rideStar:undefined}:{})}};
      }
      return next;
    });
  }

  function openNumbers() {
    if (dailyLimitReached(saveRef.current)) openDock();
    else go('numbers', 'すきな あそびを えらぼう！');
  }

  function practiceStep(kind:FocusKind, step:(s:Save)=>Save) {
    const focused=readFocus(saveRef.current,activePilot)?.kind===kind;
    return update(s=>noteParentAnalyticsDay(withPracticeFocus(s,activePilot,kind,step),activePilot),focused);
  }

  function openSpatial(kind:SpatialKind) {
    if(dailyLimitReached(saveRef.current)) {openDock(); return;}
    const next=practiceStep(kind,s=>startSpatialPractice(s,kind));
    if(dailyLimitReached(next)) {openDock(next);return;}
    const trial=next.spatialExercises?.[kind];
    if(!trial) return;
    const q=spatialQuestionFor(kind,trial);
    const voice=missionVoice(q);
    sound.prefetch([voice,q.hint,q.win]);
    setSpatialKind(kind);
    go('spatial-practice',trial.answered?'':voice);
  }
  function nextSpatial(kind:SpatialKind,id:string) {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const prev=saveRef.current.spatialExercises?.[kind];
    const trial=practiceStep(kind,s=>advanceSpatialPractice(s,kind,id)).spatialExercises?.[kind];
    if(trial && trial!==prev){
      const q=spatialQuestionFor(kind,trial);
      const voice=missionVoice(q);
      sound.prefetch([voice,q.hint,q.win]);
      speak(voice);
    }
  }

  function openShare() {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const next=practiceStep('share',s=>startSharePractice(s));
    if(dailyLimitReached(next)){openDock(next);return;}
    const trial=next.shareExercise;
    if(!trial)return;
    sound.prefetch(shareVoices());
    go('share-practice',trial.answered?'':shareQuestionFor(trial).voice);
  }
  function nextShare(id:string) {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const old=saveRef.current.shareExercise;
    const trial=practiceStep('share',s=>advanceSharePractice(s,id)).shareExercise;
    if(trial&&trial!==old)speak(shareQuestionFor(trial).voice);
  }

  function openTier2(kind:Tier2Kind) {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const next=practiceStep(kind,s=>startTier2Practice(s,kind));
    if(dailyLimitReached(next)){openDock(next);return;}
    const trial=next[`${kind}Exercise`];
    if(!trial)return;
    setTier2Kind(kind);
    const q=tier2QuestionFor(kind,trial);
    if(next.sound&&next.voice)sound.prefetch([q.voice,q.hint,q.win]);
    go('tier2-practice',trial.answered?'':q.voice);
  }
  function nextTier2(kind:Tier2Kind,id:string) {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const old=saveRef.current[`${kind}Exercise`];
    const trial=practiceStep(kind,s=>advanceTier2Practice(s,kind,id))[`${kind}Exercise`];
    if(trial&&trial!==old){
      const q=tier2QuestionFor(kind,trial);
      if(saveRef.current.sound&&saveRef.current.voice)sound.prefetch([q.voice,q.hint,q.win]);
      speak(q.voice);
    }
  }

  function openStory() {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const next=practiceStep('story',s=>startStoryPractice(s));
    if(dailyLimitReached(next)){openDock(next);return;}
    const trial=next.storyExercise;
    if(!trial)return;
    if(!trial.answered&&next.sound&&next.voice)sound.prefetch(storyQuestionFor(trial).lines);
    // StoryMission owns the tracked playback; never send the script to the guide or bulk voice queue.
    go('story-practice');
  }
  function nextStory(id:string) {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const old=saveRef.current.storyExercise;
    const next=practiceStep('story',s=>advanceStoryPractice(s,id));
    if(next.storyExercise&&next.storyExercise!==old&&next.sound&&next.voice)
      sound.prefetch(storyQuestionFor(next.storyExercise).lines);
  }

  function openGridMap() {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const next=practiceStep('gridMap',s=>startGridMapPractice(s));
    if(dailyLimitReached(next)){openDock(next);return;}
    const trial=next.gridMapExercise;
    if(!trial)return;
    const q=gridMapQuestionFor(trial);
    sound.prefetch([q.voice,q.hint,q.win]);
    go('gridmap-practice',trial.answered?'':q.voice);
  }
  function nextGridMap(id:string) {
    if(dailyLimitReached(saveRef.current)){openDock();return;}
    const old=saveRef.current.gridMapExercise;
    const trial=practiceStep('gridMap',s=>advanceGridMapPractice(s,id)).gridMapExercise;
    if(trial&&trial!==old){
      const q=gridMapQuestionFor(trial);
      sound.prefetch([q.voice,q.hint,q.win]);
      speak(q.voice);
    }
  }

  function setNumeralQuestion(current: Save, index: number) {
    setNumeralPractice({index,lesson:{
      id: studySession.current + ':numeral:' + index,
      source: 'すうじ コール',
      plan: planNumeral(current.foundationV1?.numerals ?? numeralStart, Math.random, studySession.current),
    }});
  }

  function openNumeralPractice() {
    const current = saveRef.current;
    if (dailyLimitReached(current)) { openDock(current); return; }
    go('numeral-practice');
    setNumeralQuestion(current,0);
  }

  function setKotobaQuestion(current:Save,mode:'comms'|'read',index:number) {
    const id=studySession.current+':kotoba:'+index;
    const domain=mode==='read'?'reading':index%2?'dialogue':'listen';
    const kanaEnabled=foundationMode(current.foundationV1,activePilot,'kana')!=='off';
    setKotobaPractice({mode,index,lesson:{id,source:mode==='read'?'ことばよみ':'カイザーつうしん',
      plan:planKotoba(current.kotobaV1,domain,studySeed(id),current.foundationV1?.kanaProgress,undefined,
        {kanaEnabled,advanced:advancedKotoba(current.learningEngineV1,kanaEnabled)})}});
  }

  function openKotobaPractice(mode:'comms'|'read') {
    const current=saveRef.current;
    if(dailyLimitReached(current)){openDock(current);return;}
    go('kotoba-practice');
    setKotobaQuestion(current,mode,0);
  }

  function settleMenuLesson(lesson:FrozenLesson,result:FoundationResult) {
    return update(s=>{
      const settled=settleFoundation(s,activePilot,lesson,studySession.current,result);
      return settled===s?s:chargeGiantQuestion(settled);
    });
  }

  function openCognitive(kind: CognitiveKind, back: 'numbers'|'letters'|'brain') {
    const previous = saveRef.current;
    if (dailyLimitReached(previous)) { openDock(previous); return; }
    cognitiveBack.current = back;
    composeSupport.current={misses:0,next:false};
    const current = practiceStep(kind,s => startCognitive(withToday(s), kind));
    if (current.cognitiveRun?.kind!==kind) return;
    sound.prefetch(cognitiveVoices[kind]());
    const q = questionForCognitive(current.cognitiveRun);
    go('cognitive', q?.kind === 'compose' && current.cognitiveRun?.mode !== 'answered' &&
      !frozenFoundation(current,'practice',current.cognitiveRun?.id) ? q.voice : '');
  }

  function nextCognitive(redo: boolean, expected: string) {
    const previous = saveRef.current;
    if (previous.cognitiveRun?.id !== expected || previous.cognitiveRun.mode !== 'answered') return;
    if (!redo && dailyLimitReached(previous)) { openDock(previous); return; }
    if(previous.cognitiveRun.kind==='compose' && !redo) {
      composeSupport.current={misses:0,next:composeSupport.current.misses>=2};
    }
    const next = redo ? update(redoCognitive) : practiceStep(previous.cognitiveRun.kind,s=>advanceCognitive(applyKaiserFoundationCommands(s,activePilot)));
    const q = questionForCognitive(next.cognitiveRun);
    if (q?.kind === 'compose'&&!frozenFoundation(next,'practice',next.cognitiveRun?.id)) speak(q.voice);
    else setGuide('');
  }

  function practiceOffer(current:Save,q:Question,id:string) {
    const f=readFocus(current,activePilot);
    const focus=f?.attempt===id && f.kind===q.kind ? f : undefined;
    const settings=focus ? setProgressTheme(current.progressSettings,focus.kind,focus.level) : current.progressSettings;
    const offered=studyOffer(current,q,settings);
    const guide=learningAttempt(current.learningEngineV1,'practice:'+id)?.guide ?? offered.guide;
    return {focus,guide};
  }

  function wrapPractice(q:Question,id:string,child:ReactNode) {
    const key='practice:'+id;
    const offer=practiceOffer(save,q,id);
    return <AnswerScaffold key={key} question={q} interleaveAnswer={q.kind==='mora'&&foundationMode(save.foundationV1,activePilot,'kana')!=='off'} guide={offer.guide} initial={stateForStudy(save,key)} onChange={gate=>update(s=>{
      const old=stateForStudy(s,key);
      const before=gate.revision!==old.revision;
      const next=updateStudyAttempt(s,activePilot,key,q,gate,{level:questionLevel(q,s.progressSettings),guide:offer.guide,stage:offer.guide});
      if(!before||gate.practiceOnly===true)return next;
      switch(q.kind) {
        case 'compose':case 'mora':{
          const e=s.cognitiveRun;
          if(!e||e.id!==id||e.mode==='answered'||e.unassessed)return next;
          const v=practiceVariant(e,t=>questionForCognitive(t)!,key,gate.revision);
          return v===e?next:{...next,cognitiveRun:{...v,moraStep:undefined,moraWrong:undefined,assisted:undefined}};
        }
        case 'bridge':case 'camera':case 'turntable':case 'cargo':{
          const k=q.kind,e=s.spatialExercises?.[k];
          if(!e||spatialAttemptId(k,e)!==id||e.pending||e.answered)return next;
          const v=practiceVariant(e,t=>spatialQuestionFor(k,t),key,gate.revision);
          return v===e?next:{...next,spatialExercises:{...s.spatialExercises,[k]:{...v,progress:undefined}}};
        }
        case 'share':{
          const e=s.shareExercise;
          if(!e||shareAttemptId(e)!==id||e.pending||e.answered)return next;
          const v=practiceVariant(e,shareQuestionFor,key,gate.revision);
          return v===e?next:{...next,shareExercise:{...v,progress:undefined}};
        }
        case 'gridMap':{
          const e=s.gridMapExercise;
          if(!e||gridMapAttemptId(e)!==id||e.pending||e.answered)return next;
          const v=practiceVariant(e,gridMapQuestionFor,key,gate.revision);
          return v===e?next:{...next,gridMapExercise:{...v,progress:undefined}};
        }
        case 'story':{
          const e=s.storyExercise;
          if(!e||storyAttemptId(e)!==id||e.pending||e.answered||e.progress?.exposure==='visual')return next;
          const v=practiceVariant(e,storyQuestionFor,key,gate.revision);
          return v===e?next:{...next,storyExercise:{...v,progress:undefined}};
        }
        case 'balance':case 'fold':{
          const k=q.kind,field=`${k}Exercise` as const,e=s[field];
          if(!e||tier2AttemptId(k,e)!==id||e.pending||e.answered)return next;
          const v=practiceVariant(e,t=>tier2QuestionFor(k,t),key,gate.revision);
          return v===e?next:{...next,[field]:{...v,progress:undefined}};
        }
        default:return next;
      }
    })}>{child}</AnswerScaffold>;
  }

  function recordPractice(q:Question,id:string,first:boolean,eligible:boolean,
    accept:(s:Save,first:boolean)=>Save, mode='practice') {
    if (screen!==liveScreen.current || renderedStudySession!==studySession.current) return;
    update(s=>{
      const key='practice:'+id,gate=stateForStudy(s,key);
      const allow=eligible&&!gate.practiceOnly &&
        (q.kind!=='story' || (s.sound && s.voice && s.storyExercise?.progress?.exposure==='heard')) &&
        (q.kind!=='mora' || (s.sound && s.voice && !s.cognitiveRun?.unassessed));
      const result=accept(s,first&&!gate.assisted&&!gate.misses&&allow);
      if(result===s||mode==='redo')return result;
      const {focus,guide}=practiceOffer(s,q,id);
      // Latch once. Keep the marker through a pending reveal so a reload
      // cannot apply its legacy progress to Auto. Clear on settlement.
      return commitStudy(result,activePilot,key,renderedStudySession,q,first,allow,undefined,focus ? true : undefined,
        gate.assisted,undefined,{source:'practice',guide,level:questionLevel(q),lane:focus?.lane,
          reasons:studyReasons(gate,0,!allow,q.kind==='story' && !!s.storyExercise?.progress?.replayed)});
    });
  }

  function markBoardPractice(expected: BoardRunKey, index: number, field: 'cognitiveAssisted'|'cognitiveUnassessed') {
    const live = saveRef.current.sugoroku;
    if (!live || !sameBoard(live,expected) || live.board.phase !== 'question' ||
        live.board.solved !== index || live.pending || live[field]) return;
    update(previous => ({ ...previous, sugoroku:{ ...live, [field]:true } }));
  }

  function openLetters() {
    if (dailyLimitReached(saveRef.current)) openDock();
    else go('letters', 'もじレーザー！ すきな あそびを えらぼう！');
  }

  function openBrain() {
    if (dailyLimitReached(saveRef.current)) openDock();
    else go('brain', brainLines.menu);
  }

  function equipReward({ category, index }: CapsuleDrop):boolean {
    if (!isCurrentPilot() || liveScreen.current!==screen || !owns(saveRef.current,category,index)) return false;
    const next = update(previous => ({ ...previous, robot: { ...previous.robot, [category]: index } }),true);
    if (next.robot[category]!==index) return false;
    setCategory(category);
    setPose(n => n + 1);
    if (screen !== 'capsule' && screen !== 'saved-gift') sound.effect('dock');
    const complete = awakenedSet(next.robot);
    sound.say(complete ? lines.awaken(awakenedName(complete)) : 'パーツを そうび したぞ！');
    return true;
  }

  function solve(first: boolean, charge: 1 | 2 | 4, slips = 0, foundation?: FoundationResult) {
    if (!mission || !isCurrentPilot() || screen!=='mission' || liveScreen.current!==screen ||
      mission.id!==serial.current || (missionStudyId && currentStudyOffer.current?.key!==missionStudyId)) return;
    const question = visibleMissionQuestion??mission.questions[index];
    if(missionStudyId&&answeredStudy.current===missionStudyId)return;
    if(foundation&&missionFoundation){
      answeredStudy.current=missionFoundation.id;
      update(s=>chargeGiantQuestion(settleFoundation(s,activePilot,missionFoundation,mission.learningSession!,foundation)));
      energy.current+=charge;
      return;
    }
    if(missionStudyId){
      answeredStudy.current=missionStudyId;
      const gate=stateForStudy(saveRef.current,missionStudyId);
      update(s=>{
        const eligible=!gate.practiceOnly && (question.kind!=='read'||question.support||s.sound&&s.voice);
        // A hand-picked glyph bypasses the offer generator. Use its actual
        // rank, not the recommendation or a parent's global letter level.
        const handPicked=mission.chosenGlyph && index===0 && question.kind==='trace' && !question.adaptiveLevel;
        const level=handPicked && !ranks.some(row=>row.includes(question.value)) ? 0
          : questionLevel(question,handPicked ? undefined : s.progressSettings);
        return chargeGiantQuestion(commitStudy(s,activePilot,missionStudyId,mission.learningSession!,question,first,eligible,
          missionOffer?.level,missionOffer?.fixed,!!slips,undefined,{source:'mission',guide:missionOffer?.guide,
            level,reasons:studyReasons(gate,slips,!eligible)}));
      });
      first=first&&!gate.assisted&&!gate.misses&&!gate.practiceOnly
        && (question.kind!=='read'||question.support||saveRef.current.sound&&saveRef.current.voice);
    }
    energy.current += first?charge:1;
    // ひらめき first: its string/shape answers must never touch the numbers or read maps.
    if (isBrain(question)) {
      const key = brainKey(question);
      update(previous => {
        const brain = { ...previous.brain };
        brain[key] = Math.min(2, (brain[key] ?? 0) + (first || !brain[key] ? 1 : 0));
        // ⭐ / 🧩: the figure's assist and rank, the silhouette's guide stage (v6.8–6.9).
        const progress = question.kind === 'dots' ? { dotsProgress: recordDots(previous.dotsProgress ?? {}, question.figure, question.assist, slips) }
          : question.kind === 'tangram' ? { tangramProgress: recordTangram(previous.tangramProgress ?? {}, question.puzzle, question.guide, slips) } : {};
        const next = recordBrain({ ...withToday(previous), brain, ...progress }, question.kind, first);
        return missionStudyId ? next : chargeGiantQuestion(next);
      });
      return;
    }
    if (question.kind === 'word' || isCognitive(question) || isSpatial(question) || isShare(question) || isGridMap(question) || isStory(question) || isTier2(question)) return;
    const domain = question.kind === 'trace' ? 'trace' : typeof question.value === 'number' ? 'numbers' : 'read';
    const key = question.kind === 'complement' ? 'to10-' + question.value : String(question.value);
    update(previous => {
      const levels = { ...previous[domain] };
      const domainMode=domain==='read'||domain==='trace'&&!/^\d+$/.test(key)?'kana':'numbers';
      const legacy=activePilot==='riku'&&foundationMode(previous.foundationV1,activePilot,domainMode)==='off';
      if(first||legacy)levels[key] = Math.min(2, (levels[key] ?? 0) + 1);
      let quick = previous.quick;
      if (!missionStudyId && (question.kind === 'count' || question.kind === 'pods') && question.value > 0) {
        const stats = quick[key] ?? { seen: 0, fast: 0 };
        quick = { ...quick, [key]: { seen: stats.seen + 1, fast: stats.fast + Number(charge === 4) } };
      }
      const next = { ...withToday(previous), quick, [domain]: levels };
      return missionStudyId ? next : chargeGiantQuestion(next);
    });
  }

  function advance() {
    if (!isCurrentPilot() || !mission || index >= mission.questions.length - 1) return;
    update(s=>applyKaiserFoundationCommands(s,activePilot));
    setIndex(index + 1);

  }

  function finishBattle() {
    if (!isCurrentPilot() || !mission || completed.current) return;
    completed.current = true;
    const { save: nextSave, ...reward } = completeMission(saveRef.current, energy.current, Math.random, dayKey(), mission.trip,'no-capsules',activePilot);
    update(() => nextSave);
    setRewardCursor(0);
    setResult(reward);
    openTheater(false);
  }

  const doPose = () => {
    setPose(previous => previous + 1);
    sound.effect('bigclank');
    sound.effect('transform');
    const launch=awakened ? lines.awaken(awakenedName(awakened)) : lines.launch(parts.weapon[save.robot.weapon]);
    sound.say(voiceIds(launch)?launch:'やったね！');
  };

  function toggleSound() {
    if (screen==='parent' || liveScreen.current!==screen || !isCurrentPilot()) return;
    const next = update(previous => ({ ...previous, sound: !previous.sound }));
    sound.configure(next);
    if (next.sound) {
      sound.unlock();
      if(screen==='title' || screen==='kotoba-practice' || screen==='numeral-practice') return;
      const board=next.sugoroku?.board;
      if (screen==='sugoroku' && board?.v===3 && board.phase==='moving') sound.prefetch(diceClipTexts);
      else sound.say(guide || 'おと オン！');
    }
  }
  const spatialTrial=save.spatialExercises?.[spatialKind];
  const spatialQuestion=useMemo(()=>screen==='spatial-practice'&&spatialTrial ? spatialQuestionFor(spatialKind,spatialTrial) : undefined,
    // Placement, rotation, and feedback do not replace the puzzle or its scene.
    [screen,spatialKind,spatialTrial?.seed,spatialTrial?.level,spatialTrial?.avoid]);
  const shareTrial=save.shareExercise;
  const shareQuestion=useMemo(()=>screen==='share-practice'&&shareTrial ? shareQuestionFor(shareTrial) : undefined,
    [screen,shareTrial?.seed,shareTrial?.level,shareTrial?.avoid]);
  const tier2Trial=save[`${tier2Kind}Exercise`];
  const tier2Question=useMemo(()=>screen==='tier2-practice'&&tier2Trial?tier2QuestionFor(tier2Kind,tier2Trial):undefined,
    [screen,tier2Kind,tier2Trial?.seed,tier2Trial?.level,tier2Trial?.avoid]);
  const tier2Id=tier2Trial?tier2AttemptId(tier2Kind,tier2Trial):undefined;
  const storyTrial=save.storyExercise;
  const storyQuestion=useMemo(()=>screen==='story-practice'&&storyTrial ? storyQuestionFor(storyTrial) : undefined,
    [screen,storyTrial?.seed,storyTrial?.level,storyTrial?.avoid]);
  const gridMapTrial=save.gridMapExercise;
  const gridMapQuestion=useMemo(()=>screen==='gridmap-practice'&&gridMapTrial ? gridMapQuestionFor(gridMapTrial) : undefined,
    [screen,gridMapTrial?.seed,gridMapTrial?.level,gridMapTrial?.avoid]);
  const cognitiveRun = save.cognitiveRun;
  const cognitiveQuestion = screen === 'cognitive' ? questionForCognitive(cognitiveRun) : undefined;
  const boardRun = save.sugoroku;
  const board = boardRun?.board;
  const boardArena = boardRun ? arenaFor(boardRun) : 'city';
  const boardBase = screen === 'sugoroku' && boardRun && board?.phase === 'question'
    ? offeredBoardQuestion(save,boardRun) : undefined;
  const boardQuestion = supportedKana(boardBase,activePilot,save.foundationV1);
  const boardFoundation=boardRun&&frozenFoundation(save,'board',boardFoundationId(boardRun));
  const cognitiveFoundation=frozenFoundation(save,'practice',cognitiveRun?.id);
  const boardSlot=board && currentBoardChallenge(board)?.slotId;
  const boardGateId=boardRun?.learningVersion&&boardQuestion&&board?boardStudyId(boardRun,board.solved):undefined;
  const boardGate=boardGateId?stateForStudy(save,boardGateId):undefined;
  const boardKind = board && questionKind(board);
  const batch = board?.phase === 'question' ? questionBatch(board) : undefined;
  const boardLength = batch?.length;
  const boardIndex = batch?.index ?? 0;
  const routeLine = boardRun ? station(boardRun.atDistance).line : 0;
  const boardOpponent = boardRun?.journeyRide ? worlds[boardRun.journeyRide.worldId].enemy
    : board && board.v !== 1 && (boardKind === 'middle' || boardKind === 'final')
    ? bossCard(routeLine, boardKind === 'final') : board?.v === 1 && isGoal(board) ? bossCard(routeLine, false) : 2;
  const stationCall = boardIndex !== 0 ? '' : boardKind === 'final' ? sugorokuLines.final
    : boardKind === 'middle' ? board?.v===3 ? sugorokuLines.deploy : sugorokuLines.monster
    : board?.v === 1 && boardLength === 2 ? sugorokuLines.lock : '';
  const boardVoice = screen !== 'sugoroku' || !board ? '' : boardQuestion
    ? boardFoundation || voiceOwnsPrompt(boardQuestion) ? '' : [stationCall, missionVoice(boardQuestion)].filter(Boolean).join(' ')
    : (board.phase === 'event' || board.phase === 'lucky' ? eventCalls[board.pos] ?? ''
      : board.phase === 'branch' ? sugorokuLines.branch
      : board.phase === 'rock' ? sugorokuLines.rock
      : board.phase === 'repair' ? sugorokuLines.repair
      : board.phase === 'mist' ? sugorokuLines.mist
      : board.phase === 'complete' ? sugorokuLines.complete
      : board.phase === 'idle' ? sugorokuLines.roll : '');
  const previousBoardPhase = useRef<string | undefined>(undefined);
  useEffect(() => {
    const afterStep = previousBoardPhase.current === 'moving' || previousBoardPhase.current === 'event' || previousBoardPhase.current === 'lucky';
    previousBoardPhase.current = screen === 'sugoroku' ? board?.phase : undefined;
    if (boardVoice) sound.say(boardVoice, afterStep || (board?.phase === 'idle' && board.pos === 0));
  }, [boardVoice, board?.solved, board?.phase, board?.pos, screen]);

  const missionStudyId=screen==='mission'&&mission?.learningSession?mission.learningSession+':'+index:undefined;
  const missionBase=screen==='mission'?mission?.questions[index]:undefined;
  if(missionStudyId&&missionBase&&currentStudyOffer.current?.key!==missionStudyId){
    currentStudyOffer.current={key:missionStudyId,offer:studyOffer(save,missionBase),lastRevision:0};
  }
  const missionOffer=missionStudyId&&currentStudyOffer.current?.key===missionStudyId?currentStudyOffer.current.offer:undefined;
  const missionGate=missionStudyId?stateForStudy(save,missionStudyId):undefined;
  // Latching the outcome clears the engine's active attempt. Hold the offered
  // variant through the reveal so a child is not remounted mid-animation.
  const frozen=currentStudyOffer.current;
  if(frozen&&frozen.key===missionStudyId&&missionGate) {
    frozen.lastRevision=Math.max(frozen.lastRevision,missionGate.revision);
    missionGate.revision=frozen.lastRevision;
  }
  const offeredMissionQuestion=useMemo(()=>{
    if(!missionStudyId||!missionBase||!missionOffer||mission?.chosenGlyph&&index===0)return missionBase;
    return missionOffer.level!==missionOffer.initialLevel
      ? adaptQuestionLevel(missionBase,studySeed(missionStudyId),missionOffer.level,save) : missionBase;
    // A current offer never shifts under the child's finger.
  },[missionStudyId,missionBase,missionOffer,mission?.chosenGlyph,index]);
  const displayMissionQuestion=useMemo(()=>{
    if(!offeredMissionQuestion||!missionStudyId||!missionGate?.revision)return offeredMissionQuestion;
    return equivalentQuestion(offeredMissionQuestion,studySeed(missionStudyId),missionGate.revision,save);
  },[offeredMissionQuestion,missionStudyId,missionGate?.revision]);
  const visibleMissionQuestion=useMemo(()=>supportedKana(displayMissionQuestion,activePilot,save.foundationV1),
    [displayMissionQuestion,activePilot,save.foundationV1?.policy.kana]);
  const missionFoundation=useMemo<FrozenLesson|undefined>(()=>{
    if(!missionBase||!missionStudyId)return;
    const writing=missionBase.kind==='trace'&&activePilot==='ao'&&foundationMode(save.foundationV1,activePilot,'kana')!=='off'&&
      (index>0||!mission?.chosenGlyph);
    const plan=writing ? planKotoba(save.kotobaV1,'writing',studySeed(missionStudyId),save.foundationV1?.kanaProgress,index===0?mission?.circuit:undefined)
      : planLesson(activePilot,save.foundationV1,missionBase,studySeed(missionStudyId),{
      session:mission?.learningSession, voice:save.sound&&save.voice,
      autoLevel:missionOffer?.fixed?undefined:missionOffer?.level,
    });
    if(plan)return {id:missionStudyId,plan,source:missionBase.kind,
      initial:missionOffer?.initialLevel,presented:missionOffer?.level,fixed:missionOffer?.fixed};
  },[missionBase,missionStudyId,activePilot,missionOffer,mission?.circuit,mission?.chosenGlyph,index]);
  useEffect(()=>{
    if(visibleMissionQuestion&&!missionFoundation&&!voiceOwnsPrompt(visibleMissionQuestion))speak(missionVoice(visibleMissionQuestion));
  },[visibleMissionQuestion,missionFoundation]);

  const todayRuns = save.day === dayKey() ? save.todayRuns : 0;

  const reduced = save.reducedFx || systemReduced;
  const foundationNumbers=foundationMode(save.foundationV1,activePilot,'numbers')!=='off';
  const foundationKana=foundationMode(save.foundationV1,activePilot,'kana')!=='off';
  const letterPractice=screen==='practice'||screen==='kotoba-practice';
  const legacyGuidance=activePilot==='riku'&&!foundationNumbers&&
    foundationMode(save.foundationV1,activePilot,'kana')==='off';
  const awakened = awakenedSet(save.robot);
  const reward = result?.drops[capsuleIndex];
  const canEquip = reward && save.robot[reward.category] !== reward.index;
  const here = station(save.distance);
  const pendingGate = save.journeyV1?.pendingGate;
  const inTransit = save.sugorokuReward ?? boardRun;
  const handover=<TurnHandover key={activePilot} pilot={activePilot} enabled={turnReminder}
    onSwitch={id=>beforePlay(id,()=>changePilot(id,true))}/>;
  const homeWorld = inTransit ? worldFor(inTransit) : pendingGate?.from ?? nextWorld(save);
  const homeArena = inTransit ? arenaFor(inTransit) : worlds[homeWorld].arena;
  const onNightRide=(inTransit?.journeyRide??pendingGate)?.tour==='night';
  const mapWorld=screen==='adventure-map' && !inTransit && !pendingGate && mapTour==='night' ? nextWorld(save,'night') : homeWorld;
  const mapOverride=mapTour==='night'?save.journeyV1?.nightOverride:save.journeyV1?.override;
  const canSwitch=!inTransit && !pendingGate && isNightUnlocked(save);
  const picker = <HangarScenery key={pilotEpoch} save={save} pick={id => {
    const next = update(previous => ({ ...withToday(previous), stagePick: id ? {id,day: dayKey()} : undefined }));
    sound.effect('connect');
    speak(lines.place(places[stageFor(next)][1]));
  }}/>;
  if (screen==='board-retry') return <div className="app" data-active-pilot={activePilot}>
    <main className="content"><section className="stack panel" data-screen="board-retry">
      <h2 role="alert">きろくを ほぞん できなかったよ</h2>
      <Tap data-board-retry="" className="gold" onClick={retryCheckpoint}>↻ もういちど</Tap>
      <Tap onClick={()=>{retryPoint.current=undefined;go('home');}}>🏠 きちに かえる</Tap>
    </section></main>
  </div>;
  const replay=screen==='gate-replay' && replayFrom ? replayGate(save,activePilot,replayFrom,mapTour) : undefined;
  if (replay) return <div className="app" data-active-pilot={activePilot} data-reduced={reduced || undefined}>
    <JourneyGate replay gate={replay} save={save} muted={!save.sound} reduced={reduced}
      onHome={()=>go('home')} onNext={()=>go('adventure-map')}/>
  </div>;
  if (screen==='journey-gate' && pendingGate) return <div className="app" data-active-pilot={activePilot} data-reduced={reduced || undefined}>
    <JourneyGate key={activePilot+':'+pendingGate.serial} gate={pendingGate} save={save} saveError={!!saveNotice}
      homeOnly={!connection(pendingGate,acknowledgeGate(save,activePilot,pendingGate))}
      nextLabel={pendingGate.tour==='night' && pendingGate.kind==='finale'?'ほしぞらの ちずへ':undefined}
      muted={!save.sound} reduced={reduced} onSound={toggleSound} afterOpen={handover}
      onHome={()=>closeGate(pendingGate,false)} onNext={()=>closeGate(pendingGate,true)}/>
  </div>;
  function enterTitan(id:TitanId,practice = false) {
    if (!isCurrentPilot() || liveScreen.current !== screen) return;
    const current = saveRef.current;
    if (practice ? !counterForm(id,battleStats(current)) || !current.titanV1?.met[id] : !titanUnlocked(current,id)) return;
    if (!practice && dailyLimitReached(current)) { openDock(); return; }
    if (!practice) update(s=>markTitan(s,id,'met'),true);
    setTitanRun(prev=>({id,practice,serial:(prev?.serial ?? 0)+1}));
    go('titan','',!practice,stageFor(current,here));
  }

  if (screen === 'pilot' || screen === 'test' || screen==='wanted' || screen==='titan') {
    const test = screen === 'test', direct=screen==='wanted', titan=titanRun && screen==='titan' ? titanRun.id : undefined;
    const standalone = test || direct || !!titan;
    const lossKey = activePilot+':'+(direct ? 'wanted:'+wantedTarget(save.wanted)?.id : 'station:'+(mission?.trip?.distance ?? here.distance));
    const boardReward=!standalone&&mission?.sugoroku?save.sugorokuReward:undefined;
    const quiet=!boardReward&&result?.drops.length===0;
    const boost:PatrolBoost|undefined=!test&&!direct&&(!!boardReward||quiet)
      ? boardReward?.boost??{charge:0,weakBonus:false}:undefined;
    const leaveBattle = () => {
      if(direct || titan){go('hangar');return;}
      if (!test) {
        if (boardReward) advanceReceipt();
        else go(quiet?'finish':'capsule',quiet?'ミッション クリア！':'');
      }
      else if (dailyLimitReached(saveRef.current)) openDock();
      else go('hangar');
    };
    if (giantRun) return <div className="app" data-reduced={reduced || undefined} data-active-pilot={activePilot}>
      <section className="giant-screen" data-screen="giant" data-awakening={giantRun.awakening} data-card={giantRun.card}>
        <View fallback={<Tap onClick={leaveBattle}>🎁 つぎへ</Tap>}>
          <GiantBattle3D setup={giantRun.setup} card={giantRun.card} reduced={reduced} soundEnabled={save.sound} onSound={toggleSound} onExit={leaveBattle} onLoss={()=>{
            if (titan && !giantRun.lost) update(s=>markTitan(s,titan,'lost'),true);
          }} onWin={() => {
            // Only a won giant battle costs the ticket, and a perfect fight never does.
            if (giantPaid.current) return;
            giantPaid.current = true;
            update(previous=>{
              const spent = giantRun.awakening === 'ticket' ? spendGiantTicket(previous) : previous;
              if (titan) return giantRun.setup.fraction === undefined ? spent : markTitan(spent,titan,'won');
              if (giantRun.wanted && (spent.wanted?.bossId ?? 1) === (giantRun.wanted.bossId ?? 1)) {
                return {...spent,wanted:{...giantRun.wanted,hp:0,defeated:true}};
              }
              return spent;
            },true);
          }}/>
        </View>
      </section>
    </div>;
    return <div className="app" data-reduced={reduced || undefined} data-active-pilot={activePilot}>
      <Pilot key={`${pilotEpoch}:${screen}:${titan ? titanRun?.serial : mission?.id??0}`} arena={standalone ? stageFor(save,here) : mission!.arena}
        titan={titan} practice={!!(titan&&titanRun?.practice)} losses={battleLosses.current[lossKey] ?? 0}
        bossStation={boardReward ? station(boardReward.tripDistance).boss : undefined}
        laterTour={boardReward?.journeyRide?.tour==='night' || (mission?.trip?.lap ?? here.lap)>1}
        onOutcome={outcome=>{
          if (titan && !titanRun?.practice) update(s=>markTitan(s,titan,outcome),true);
          else battleLosses.current[lossKey] = outcome === 'won' ? 0 : (battleLosses.current[lossKey] ?? 0)+1;
        }}
        onStrengthen={standalone ? ()=>go('hangar',voiceIds('ぶきを つよく しよう！') ? 'ぶきを つよく しよう！' : '') : undefined}
        onRetry={titan ? ()=>enterTitan(titan) : undefined}
        night={!test&&!direct&&boardReward?.journeyRide?.tour==='night'}
        save={save} reduced={reduced} test={test} trip={standalone ? here : mission!.trip!}
        forceWanted={direct} wantedBossId={!test&&!direct&&boardReward?boardReward.wantedBossId??1:undefined}
        classic={classicBattle && !titan} patrolSeconds={mission?.sugoroku && !standalone ? classicBattle ? 30 : FIGHT_SECONDS : undefined}
        onBattleComplete={boardReward?.qualityTier!==undefined?latchBattleEnd:undefined}
        patrolBoost={boost} rideStar={!test&&!direct?boardReward?.rideStar:undefined}
        onRideStarSpent={(nextBoost,wanted)=>{if(!test&&!direct)updatePatrolBattle(wanted,nextBoost,true);}}
        onWanted={(wanted,nextBoost)=>{if(!test && !titan)updatePatrolBattle(wanted,nextBoost);}}
        onBoostChange={nextBoost=>{if(!test&&!direct)updatePatrolBattle(undefined,nextBoost);}}
        register={id => { if (!test && !direct && !mission?.sugoroku) update(previous => collect(previous, id)); }}
        tickets={giantTicketState(save).tickets}
        onTransform={(card, awakening, setup, wanted, lost) => {
          giantPaid.current = false;
          sound.stopVoice();
          setGiantRun({ card, awakening, setup, wanted, lost });
        }}
        onSound={toggleSound} exit={leaveBattle}/>
    </div>;
  }
  if (screen === 'theater') return <div className="app theater-app" data-reduced={reduced || undefined}>
    <Theater weaponLevel={battleStats(save).weaponLv} arena={movie.gallery ? stageFor(save) : mission!.arena} key={movie.run} robot={robotLook(save)} stars={equippedStars(save)} reduced={reduced}
      full={movie.gallery || Boolean(result?.fullMovie)} gallery={movie.gallery}
      onExit={() => {
        if (movie.gallery) go('hangar');
        else if (mission?.trip) {
          if (mission.sugoroku) advanceReceipt();
          else go('pilot', 'そうじゅう スタート！', mission.trip.boss);
        }
        else go(result?.drops.length===0?'finish':'capsule',result?.drops.length===0?'ミッション クリア！':'');
      }} onReplay={() => openTheater(true)}/>
  </div>;

  const pairProps={ robot:robotLook(save),stars:equippedStars(save),weaponLevel:battleStats(save).weaponLv,
    reduced,arena:stageFor(save),variant:[2,4,6,8][save.plays%4] };
  const giantTicket = giantTicketState(save);
  // A status badge only: the transformation itself starts inside a robot battle.
  const ticketCount=giantTicket.tickets>=1?`×${giantTicket.tickets}`:`${giantTicket.gauge}/${giantTicket.goal}`;
  const giantLabel='へんしん きっぷ '+ticketCount;
  const giantTrigger = <Tap className="giant-trigger" data-ready={giantTicket.tickets >= 1 || undefined}
    label={giantLabel}
    onClick={() => {
      sound.effect('small');
      if(giantTicket.tickets < 1) speak('あと いくつで まんたん？');
      setShowGiantNeed(true);
    }}><PlayCue name="ticket"/><span><span className="ticket-lead">へんしん </span>きっぷ {ticketCount}</span></Tap>;
  const fromHirameki=screen==='spatial-practice'||screen==='share-practice'||screen==='gridmap-practice'||screen==='story-practice'||screen==='tier2-practice';
  const backTo = letterPractice ? 'letters' : screen === 'cognitive' ? cognitiveBack.current :
    screen === 'numeral-practice' ? 'numbers' : fromHirameki ? 'brain' : 'home';
  const backLabel = {letters:'もじ',numbers:'かず',brain:'あそびを えらぶ',home:'きち'}[backTo];
  const partGroups = [
    {title:'からだ',icon:'body',keys:['head','shoulder','emblem']},
    {title:'そら',icon:'wing',keys:['wing','nose']},
    {title:'ぶき',icon:'sword',keys:['weapon','shield']},
    {title:'いろ・ひかり',icon:'palette',keys:['color','livery','aura']},
  ] as const;
  const categoryCue = {
    head:'helmet', shoulder:'shoulder', emblem:'emblem', wing:'wing', nose:'train',
    weapon:'duel', shield:'shield', color:'palette', livery:'ticket', aura:'beam',
  } as const;
  const partGroup=partGroups.find(group=>(group.keys as readonly string[]).includes(category))!;
  function chooseCategory(key:typeof category) {
    setCategory(key);
    setExpandedParts(undefined);
    setPartNotice(false);
    const title=categoryNames[key];
    if(voiceIds(title)) sound.say(title); else sound.effect('small');
  }
  const recommended = brainMenuIds.filter(id=>['shape','maze'].includes(id));
  const brainEntry=(id:typeof brainMenuIds[number])=><Tap key={id} className={brainMenu[id].className==='gold-lite'?'blue':brainMenu[id].className}
    onClick={()=>start(id==='scan'?'scan':brainMenu[id].kinds[0])}>
    <span>{brainMenu[id].icon}</span>{brainMenu[id].label}
  </Tap>;
  const inventory = screen === 'hangar' ? (category === 'emblem' ? emblems(save.name) : parts[category])
    .map((name, partIndex) => ({name, partIndex, unlocked: category === 'emblem' || owns(save, category, partIndex)})) : [];
  const lockedParts = inventory.filter(part => !part.unlocked);
  const partsExpanded = category === expandedParts;
  const visibleParts = [...inventory.filter(part => part.unlocked), ...lockedParts.slice(0, partsExpanded ? undefined : lockedParts.length===1?1:0)];
  const isLesson = fromHirameki || ['numeral-practice','kotoba-practice','cognitive','mission','sugoroku','practice'].includes(screen);
  if(screen==='energy-check'&&energyCheck) return <div className="app" data-active-pilot={activePilot}>
    <main className="content"><EnergyCheck {...energyCheck} onComplete={finishEnergyCheck} onExit={done=>{
      if(!done)declineEnergyCheck();
      setEnergyCheck(undefined);go('home');
    }}/></main>
  </div>;
  return <div className="app" data-reduced={reduced || undefined} data-active-pilot={activePilot}>
    {saveNotice && <div className="pilot-save-notice" role="status">{saveNotice}</div>}
    <CloudLoading show={loadingCloud}/>
    {screen !== 'title' && screen !== 'finish' && <header className="topbar" data-hangar-bar={screen==='hangar'||undefined}>
      <div className="top-left">
        {screen === 'home' ? <ParentLock open={() => go('parent')}/>
          : <button className="utility back" aria-label={backLabel} onClick={() => go(backTo)}><PlayCue name={backTo==='home'?'home':'undo'}/></button>}
      </div>
      {isLesson && !save.sound && <button className="tap lesson-recovery" onClick={toggleSound}>🔇 おとを だす 🔊</button>}
      {isLesson && save.sound && !save.voice && <span className="lesson-voice-off">👀 こえ オフ</span>}
      {screen === 'home' && (save.voucherRevealV91 ?
        <Tap label="カプセルを あける" data-saved-gift="" onClick={()=>go('saved-gift')}>🎁</Tap>
        : <strong className="daily-status" aria-label={'きょう '+todayRuns+'かい'}><span>きょう</span> 🚩 {todayRuns}</strong>)}
      {screen === 'home' && giantTrigger}
      {screen === 'hangar' && giantTrigger}
      {screen!=='parent' && <button className="utility audio" aria-label="おと" aria-pressed={save.sound}
        onClick={toggleSound}><PlayCue name={save.sound?'listen':'muted'}/></button>}
    </header>}
    {showGiantNeed && <div className="giant-ticket-modal" role="dialog" aria-modal="true" aria-label="カイザーマン へんしん パワー" data-ready={giantTicket.tickets >= 1 || undefined}
      onClick={e => { if (e.target === e.currentTarget) setShowGiantNeed(false); }}>
      <div className="giant-ticket-card">
        {giantTicket.tickets >= 1 ? <>
          <h2>🌟 へんしん パワー<br/>まんたん！</h2>
        </> : <>
          <h2>🌟 あと {giantTicket.remaining}もんで<br/>パワーまんたん！</h2>
        </>}
        <div className="ticket-story" role="img" aria-label="ロボバトルで カイザーマンにへんしん できるよ！">
          <div><PlayCue name="body"/><b>ロボバトル</b></div>
          <PlayCue name="next"/>
          <div><PlayCue name="hero"/><b>カイザーマン</b></div>
        </div>
        <div className="giant-ticket-meter">
          <div><i style={{ width: `${giantTicket.tickets >= 1 ? 100 : (100 * giantTicket.gauge) / giantTicket.goal}%` }}/></div>
          <b>{giantTicket.tickets >= 1 ? `🌟 ×${giantTicket.tickets}` : `⚡ ${giantTicket.gauge}/${giantTicket.goal}`}</b>
        </div>
        <div className="giant-ticket-actions">
          <Tap className="gold" label="しゅつどう" onClick={() => { setShowGiantNeed(false); beforePlay(activePilot, startSugoroku); }}>🚀 しゅつどう！</Tap>
          <Tap label="とじる" onClick={() => setShowGiantNeed(false)}>とじる</Tap>
        </div>
      </div>
    </div>}
    <LessonAudio.Provider value={{sound:save.sound,voice:save.voice,enable:toggleSound}}>
    <CogObservationContext.Provider value={observation=>{
      if(isCurrentPilot()&&liveScreen.current===screen&&screen!=='parent')recordKaiserObservation(activePilot,resetEpoch,observation);
    }}>
    <main data-lesson-stage={isLesson?(mission?.arena??homeArena):undefined}
      style={isLesson?{'--lesson-glow':places[mission?.arena??homeArena][4]} as CSSProperties:undefined}
      key={screen === 'title' || screen === 'home' || screen === 'parent' ? screen : pilotEpoch} ref={content} className={`content content-${screen}`} data-pilot={activePilot}>
      {screen === 'title' && <section className="title-screen" data-screen="title">
        <button className="utility title-audio" type="button" aria-label="おと" aria-pressed={save.sound} onClick={toggleSound}><PlayCue name={save.sound?'listen':'muted'}/></button>
        <div className="title-head"><h1>モジカズ<span>・</span><br/>カイザー</h1></div>
        <Stage save={save} reduced={reduced}/>
        <PilotSwitch active={activePilot} onSelect={pickPilot} placement="title"/>
        <Tap className="gold launch full" onClick={() => { sound.unlock(); beforePlay(activePilot,()=>go('home', 'ロケットで しゅつどう！')); }}><PlayCue name="home"/> きちへ はっしん！ <PilotMark id={activePilot}/></Tap>
      </section>}
      {screen === 'home' && <section className="home-screen" data-screen="home">
        {offered?<EnergyInvitation robot={<Stage save={save} arena={homeArena} reduced={reduced}/>}
          start={beginEnergyCheck} later={declineEnergyCheck}/>:<div className="home-hero">
          <Stage save={save} arena={homeArena} reduced={reduced} pose={pose} onPose={doPose}/>
          <JourneyTicket worldId={homeWorld} night={onNightRide} onOpenMap={openAdventureMap}
            mode={save.sugorokuReward?'reward':pendingGate?'gate':boardRun?'resume':'frontier'}/>
        </div>}
        <div className="home-actions">
          <PilotSwitch active={activePilot} onSelect={pickPilot} placement="home"/>
          <Tap className="gold patrol full" onClick={()=>beforePlay(activePilot,startSugoroku)}><PlayCue name="boost"/>しゅつどう！<PilotMark id={activePilot}/></Tap>
          <div className="menu-grid">
            <Tap className="blue" onClick={openNumbers}><PlayCue name="numbers"/>かず</Tap>
            <Tap className="purple" onClick={openLetters}><PlayCue name="pencil"/>もじ</Tap>
            <Tap className="brain-link" onClick={openBrain}><PlayCue name="crystal"/>{brainLabel}</Tap>
            <Tap className="adventure-link" data-adventure-map="" label="ぼうけん ちず" onClick={openAdventureMap}><PlayCue name="map"/><b>ぼうけん ちず</b></Tap>
            <Tap onClick={() => go('hangar','パーツを えらぼう！')}><PlayCue name="robot"/>ロボ</Tap>
            <Tap onClick={() => go('book','なかまを タップ！')}><PlayCue name="book"/>ずかん</Tap>
          </div>
        </div>
        {newVersion && !saveNotice ? <button className="version update" onClick={applyUpdate}>🔄 あたらしい ばんに する</button>
          : <small className="version">v14.0.1</small>}
      </section>}
      {screen==='adventure-map' && <AdventureMap key={mapTour} tour={mapTour} initialChoice={replayFrom} onSwitch={canSwitch?switchTour:undefined}
        stops={journeyMap(save,mapTour).map((stop):JournalStop=>stop.kind==='cloud' ? stop : {
          ...stop,name:worlds[stop.worldId].name,stamped:stop.kind==='cleared'||!!stop.historic,
          canReplay:!!replayGate(save,activePilot,stop.worldId,mapTour),
          canRide:!mapOverride || mapOverride.worldId===stop.worldId,
          selected:mapWorld===stop.worldId,
        })}
        resume={save.sugorokuReward?'reward':pendingGate?'gate':boardRun?'ride':undefined}
        onTravel={id=>requestRide(id,mapTour)} onReplay={openGateReplay} onResume={startSugoroku} onPractice={()=>go('map','えきを タップ！')}/>}
      {screen === 'map' && <RouteMap save={save} start={distance => start('patrol', undefined, false, distance)}/>}
      {screen === 'numbers' && <section className="stack" data-screen="numbers" data-numeral-menu={foundationNumbers || undefined}>
        <h1>🔢 かず</h1>
        <Tap className="gold full" onClick={() => start('numbers')}>🎲 おまかせ</Tap>
        <Tap className="blue full" onClick={() => openCognitive('compose','numbers')}>🚃 {cognitiveLabels.compose}</Tap>
        {foundationNumbers && <Tap className="blue full" onClick={openNumeralPractice}>🔢 すうじ コール</Tap>}
      </section>}
      {screen === 'numeral-practice' && numeralPractice && <section className="stack foundation-practice" data-screen="numeral-practice">
        <h1>🔢 すうじ コール</h1>
        <PracticePair {...pairProps} kind="numeral" spatial={false} hit={numeralPractice.index} answered={numeralPractice.index===5}>
          <div key={numeralPractice.index} className="foundation-step" data-progressed={numeralPractice.index>0||undefined}><PracticePips index={numeralPractice.index}/></div>
        {numeralPractice.index === 5 ? <div className="foundation-ending">
          <Tap className="gold" onClick={() => go('numbers')}>おしまい</Tap>{handover}
        </div> :
          <FoundationMission key={numeralPractice.lesson.id} plan={numeralPractice.lesson.plan} reduced={reduced}
            voiceAllowed={save.sound && save.voice} onSolve={result=>{
              if (liveScreen.current!=='numeral-practice' || studySession.current!==renderedStudySession || !isCurrentPilot()) return;
              const next = settleMenuLesson(numeralPractice.lesson,result);
              setNumeralQuestion(next,numeralPractice.index+1);
            }}/>}
        </PracticePair>
      </section>}
      {screen==='kotoba-practice'&&kotobaPractice&&<section className="stack foundation-practice" data-screen="kotoba-practice">
        <h1>{kotobaPractice.mode==='read'?'ことばよみ':'カイザーつうしん'}</h1>
        <PracticePair {...pairProps} kind="kotoba" spatial={false} hit={kotobaPractice.index} answered={kotobaPractice.index===5}>
          <div key={kotobaPractice.index} className="foundation-step" data-progressed={kotobaPractice.index>0||undefined}><PracticePips index={kotobaPractice.index}/></div>
        {kotobaPractice.index===5?<div className="foundation-ending">
          <Tap className="gold" onClick={()=>go('letters')}>おしまい</Tap>{handover}
        </div>:
          <FoundationMission key={kotobaPractice.lesson.id} plan={kotobaPractice.lesson.plan} reduced={reduced}
            voiceAllowed={save.sound&&save.voice} onSolve={result=>{
              if(liveScreen.current!=='kotoba-practice'||studySession.current!==renderedStudySession||!isCurrentPilot())return;
              const next=settleMenuLesson(kotobaPractice.lesson,result);
              setKotobaQuestion(next,kotobaPractice.mode,kotobaPractice.index+1);
            }}/>}
        </PracticePair>
      </section>}
      {screen === 'letters' && <section className="stack" data-screen="letters">
        <Tap className="gold full" onClick={() => start('letters')}>🎲 おまかせ</Tap>
        <div className="menu-grid">
          <Tap className="blue" onClick={() => start('read')}>🔤 よむ</Tap>
          <Tap className="blue" onClick={() => start('word')}>🚄 ことば</Tap>
          {(foundationKana||activePilot==='riku')&&<>
            <Tap className="blue" onClick={()=>openKotobaPractice('comms')}>📡 カイザーつうしん</Tap>
            <Tap className="blue" onClick={()=>openKotobaPractice('read')}>📖 ことばよみ</Tap>
          </>}
          <Tap className="purple" onClick={() => openCognitive('mora','letters')}>🔤 {cognitiveLabels.mora}</Tap>
          <Tap className="purple" onClick={() => start('trace')}>✏️ なぞる</Tap>
          <Tap onClick={() => go('practice','もじを えらぼう！')}>🔎 えらぶ</Tap>
        </div>
      </section>}
      {screen === 'brain' && <section className="stack" data-screen="brain">
        <Tap className="gold full" onClick={() => start('brain')}>🎲 おまかせ</Tap>
        <div className="menu-grid brain-grid brain-featured">{recommended.map(brainEntry)}</div>
        <div className="cog-menu-links">
          <Tap className="teal" data-spatial-launch="bridge" label={spatialStations.bridge}
            onClick={() => openSpatial('bridge')}><span><i aria-hidden="true">🌉</i> はし</span></Tap>
          <Tap className="blue" data-spatial-launch="camera" label={spatialStations.camera}
            onClick={() => openSpatial('camera')}><span><i aria-hidden="true">📷</i> カメラ</span></Tap>
          <Tap className="purple" data-spatial-launch="turntable" label={spatialStations.turntable}
            onClick={() => openSpatial('turntable')}><span><i aria-hidden="true">🔄</i> くるりん</span></Tap>
          <Tap className="teal" data-spatial-launch="cargo" label={spatialStations.cargo}
            onClick={() => openSpatial('cargo')}><span><i aria-hidden="true">🧱</i> にもつ</span></Tap>
        </div>
        <details className="brain-more"><summary>ほかの ミッション</summary>
          <div className="menu-grid brain-grid">{brainMenuIds.filter(id=>!recommended.includes(id)).map(brainEntry)}</div>
          <div className="cog-menu-links">
          <Tap className="blue" onClick={() => openCognitive('compose','brain')}>🚃 {cognitiveLabels.compose}</Tap>
          <Tap className="purple" onClick={() => openCognitive('mora','brain')}>🔤 {cognitiveLabels.mora}</Tap>
          <div className="learning-workshops">
            <Tap className="teal" data-share-launch="" label="わけっこ しゃこ" onClick={openShare}>
              <span><i aria-hidden="true">🚃</i> わけっこ</span>
            </Tap>
            <Tap className="blue" data-gridmap-launch="" label="しれい マップえき" onClick={openGridMap}>
              <span><i aria-hidden="true">🗺️</i> マップ</span>
            </Tap>
            <Tap className="blue" data-story-launch="" label="おはなし はいたつえき" onClick={openStory}>
              <span><i aria-hidden="true">📢</i> おはなし</span>
            </Tap>
            <Tap className="purple" data-balance-launch="" label="シーソー けいりょうじょ" onClick={()=>openTier2('balance')}>
              <span><i aria-hidden="true">⚖️</i> シーソー</span>
            </Tap>
            <Tap className="teal" data-fold-launch="" label="かさね・かがみ・おりがみ" onClick={()=>openTier2('fold')}>
              <span><i aria-hidden="true">🪞</i> かがみ</span>
            </Tap>
          </div>
          </div>
        </details>
      </section>}
      {screen==='tier2-practice' && tier2Trial && tier2Question && tier2Id && <section className="stack cog-session tier2-practice"
        data-screen="tier2-practice" data-tier2-kind={tier2Kind} data-tier2-mode={tier2Trial.answered?'answered':'practice'} data-level={tier2Trial.level}>
        <PracticePair {...pairProps} kind={tier2Question.kind} spatial={false} answered={!!tier2Trial.answered}>
        {tier2Trial.answered ? <section className="panel cog-result"><h2>⭐ できた！</h2><div className="cog-result-actions">
          <Tap className="gold" onClick={()=>nextTier2(tier2Kind,tier2Id)}>つぎの もんだい</Tap>
        </div></section> : wrapPractice(tier2Question,tier2Id,<Tier2Mission key={tier2Question.id + '/' + tier2Id} question={tier2Question} progress={tier2Trial.progress}
          voiceAllowed={save.sound&&save.voice} reduced={reduced}
          onProgress={input=>update(s=>saveTier2PracticeInput(s,tier2Kind,tier2Id,input))}
          onCommit={first=>recordPractice(tier2Question,tier2Id,first,true,(s,f)=>latchTier2Practice(s,tier2Kind,tier2Id,f))}
          onSolve={()=>update(s=>finishTier2Practice(s,tier2Kind,tier2Id))}/>)}
        </PracticePair>
      </section>}
      {screen==='share-practice'  && shareTrial && shareQuestion && <section className="stack cog-session share-practice"
        data-screen="share-practice" data-share-mode={shareTrial.answered?'answered':'practice'} data-level={shareTrial.level}>
        <PracticePair {...pairProps} kind={shareQuestion.kind} spatial={false} answered={!!shareTrial.answered}>
        {shareTrial.answered ? <section className="panel cog-result"><h2>⭐ できた！</h2><div className="cog-result-actions">
          <Tap className="gold" onClick={()=>nextShare(shareAttemptId(shareTrial))}>つぎの もんだい</Tap>
        </div></section> : wrapPractice(shareQuestion,shareAttemptId(shareTrial),<ShareMission key={shareQuestion.id + '/' + shareAttemptId(shareTrial)} question={shareQuestion} progress={shareTrial.progress}
          voiceAllowed={save.sound&&save.voice} reduced={reduced}
          onProgress={input=>update(s=>saveSharePracticeInput(s,shareAttemptId(shareTrial),input))}
          onCommit={first=>recordPractice(shareQuestion,shareAttemptId(shareTrial),first,true,(s,f)=>latchSharePractice(s,shareAttemptId(shareTrial),f))}
          onSolve={()=>update(s=>finishSharePractice(s,shareAttemptId(shareTrial)))}/>)}
        </PracticePair>
      </section>}
      {screen==='story-practice' && storyTrial && storyQuestion && <section className="stack cog-session story-practice"
        data-screen="story-practice" data-story-mode={storyTrial.answered?'answered':'practice'} data-level={storyTrial.level}>
        <PracticePair {...pairProps} kind={storyQuestion.kind} spatial={false} answered={!!storyTrial.answered}>
        {storyTrial.answered ? <section className="panel cog-result"><h2>⭐ できた！</h2><div className="cog-result-actions">
          <Tap className="gold" onClick={()=>nextStory(storyAttemptId(storyTrial))}>つぎの もんだい</Tap>
        </div></section> : wrapPractice(storyQuestion,storyAttemptId(storyTrial),<StoryMission key={storyQuestion.id + '/' + storyAttemptId(storyTrial)} question={storyQuestion} progress={storyTrial.progress}
          voiceAllowed={save.sound&&save.voice} reduced={reduced}
          onProgress={input=>update(s=>saveStoryPracticeInput(s,storyAttemptId(storyTrial),input))}
          onCommit={(first,_energy,_slips,eligible)=>recordPractice(storyQuestion,storyAttemptId(storyTrial),first,eligible===true,(s,f)=>latchStoryPractice(s,storyAttemptId(storyTrial),f,eligible===true))}
          onSolve={()=>update(s=>finishStoryPractice(s,storyAttemptId(storyTrial)))}/>)}
        </PracticePair>
      </section>}
      {screen==='gridmap-practice' && gridMapTrial && gridMapQuestion && <section className="stack cog-session gridmap-practice"
        data-screen="gridmap-practice" data-gridmap-mode={gridMapTrial.answered?'answered':'practice'} data-level={gridMapTrial.level}>
        <PracticePair {...pairProps} kind={gridMapQuestion.kind} spatial={false} answered={!!gridMapTrial.answered}>
        {gridMapTrial.answered ? <section className="panel cog-result"><h2>⭐ できた！</h2><div className="cog-result-actions">
          <Tap className="gold" onClick={()=>nextGridMap(gridMapAttemptId(gridMapTrial))}>つぎの もんだい</Tap>
        </div></section> : wrapPractice(gridMapQuestion,gridMapAttemptId(gridMapTrial),<GridMapMission key={gridMapQuestion.id + '/' + gridMapAttemptId(gridMapTrial)} question={gridMapQuestion} progress={gridMapTrial.progress}
          voiceAllowed={save.sound&&save.voice} reduced={reduced}
          onProgress={input=>update(s=>saveGridMapPracticeInput(s,gridMapAttemptId(gridMapTrial),input))}
          onCommit={first=>recordPractice(gridMapQuestion,gridMapAttemptId(gridMapTrial),first,true,(s,f)=>latchGridMapPractice(s,gridMapAttemptId(gridMapTrial),f))}
          onSolve={()=>update(s=>finishGridMapPractice(s,gridMapAttemptId(gridMapTrial)))}/>)}
        </PracticePair>
      </section>}
      {screen === 'spatial-practice' && spatialTrial && spatialQuestion && <section className="stack cog-session spatial-practice"
        data-screen="spatial-practice" data-spatial-kind={spatialKind} data-level={spatialTrial.level}
        data-spatial-mode={spatialTrial.answered?'answered':'practice'}>
        <header><h1>{spatialStations[spatialKind]}</h1><span className="cog-level">レベル {spatialTrial.level}</span></header>
        <PracticePair {...pairProps} kind={spatialKind} spatial={true} answered={!!spatialTrial.answered}>
        {spatialTrial.answered ? <section className="panel cog-result"><h2>⭐ できた！</h2><div className="cog-result-actions">
          <Tap className="gold" onClick={() => nextSpatial(spatialKind,spatialAttemptId(spatialKind,spatialTrial))}>つぎの もんだい</Tap>
        </div></section> :
          wrapPractice(spatialQuestion,spatialAttemptId(spatialKind,spatialTrial),<SpatialMission key={spatialQuestion.id + '/' + spatialAttemptId(spatialKind,spatialTrial)} question={spatialQuestion}
            robot={robotLook(save)} stars={equippedStars(save)} voiceAllowed={save.sound&&save.voice} reduced={reduced} foundationNumbers={foundationNumbers}
            progress={spatialTrial.progress}
            onProgress={value=>update(s=>saveSpatialPracticeInput(s,spatialKind,spatialAttemptId(spatialKind,spatialTrial),value))}
            onCommit={first=>recordPractice(spatialQuestion,spatialAttemptId(spatialKind,spatialTrial),first,true,(s,f)=>latchSpatialPractice(s,spatialKind,spatialAttemptId(spatialKind,spatialTrial),f))}
            onSolve={() => update(s=>finishSpatialPractice(s,spatialKind,spatialAttemptId(spatialKind,spatialTrial)))}/>)}
        </PracticePair>
      </section>}
      {screen === 'cognitive' && cognitiveRun && cognitiveQuestion && <section className="stack cog-session" data-screen="cognitive"
        data-theme={cognitiveRun.kind} data-level={cognitiveRun.level} data-mode={cognitiveRun.mode}>
        <header><h1>{cognitiveFoundation?'エネルギースロット':cognitiveLabels[cognitiveRun.kind]}</h1>
          {!cognitiveFoundation&&<span className="cog-level">レベル {cognitiveRun.level}</span>}</header>
        <PracticePair {...pairProps} kind={cognitiveRun.kind} spatial={false} answered={cognitiveRun.mode==='answered'}>
        {cognitiveRun.mode === 'answered' ? <section className="panel cog-result">
          <h2>⭐ できた！</h2>
          {cognitiveQuestion.kind==='mora' && !cognitiveRun.moraRetired && <MoraResult question={cognitiveQuestion}/>}
          <div className="cog-result-actions">
            {!cognitiveRun.moraRetired && <Tap className="blue" onClick={() => nextCognitive(true,cognitiveRun.id)}>おなじ もんだい</Tap>}
            <Tap className="gold" onClick={() => nextCognitive(false,cognitiveRun.id)}>つぎの もんだい</Tap>
          </div>
        </section> : <>
          {cognitiveRun.mode === 'redo' && <p className="cog-guide">もういちど れんしゅう</p>}
          {cognitiveFoundation ? <FoundationMission key={cognitiveFoundation.id} plan={cognitiveFoundation.plan} reduced={reduced}
            firstChoice={cognitiveFoundation.firstChoice}
            onChoice={n=>update(s=>rememberFoundationChoice(s,'practice',cognitiveFoundation.id,n))}
            onSolve={result=>update(s=>{
              if(s.cognitiveRun?.id!==cognitiveFoundation.id||s.cognitiveRun.mode==='answered')return s;
              if(s.cognitiveRun.mode==='redo')return {...s,cognitiveRun:{...s.cognitiveRun,mode:'answered'}};
              const next=settleFoundation(s,activePilot,cognitiveFoundation,studySession.current,result);
              return {...next,cognitiveDaily:Math.min(Number.MAX_SAFE_INTEGER,(next.cognitiveDaily??0)+Number(s.cognitiveRun.mode==='practice')),
                cognitiveRun:{...s.cognitiveRun,mode:'answered'}};
            })}/> : wrapPractice(cognitiveQuestion,cognitiveRun.id,<CognitivePuzzle key={cognitiveQuestion.id + '/' + `${cognitiveRun.id}:${cognitiveRun.mode}`} question={cognitiveQuestion} reduced={reduced}
            voiceAllowed={save.sound && save.voice} foundationKana={foundationKana} assisted={cognitiveRun.assisted || cognitiveRun.moraWrong} practiceOnly={cognitiveRun.unassessed}
            onPracticeStart={() => { if (!saveRef.current.cognitiveRun?.unassessed)
              update(s => practiceCognitive(s,cognitiveRun.id)); }}
            onFirstAssist={() => update(s => assistCognitive(s,cognitiveRun.id))}
            initialStep={cognitiveRun.moraStep}
            onStep={() => update(s => markMoraAttempt(s,cognitiveRun.id,'step'))}
            compareFrames={composeSupport.current.next}
            onMiss={() => {
              if(cognitiveQuestion.kind==='compose') composeSupport.current.misses++;
              else update(s => markMoraAttempt(s,cognitiveRun.id,'wrong'));
            }}
            onSolve={first=>recordPractice(cognitiveQuestion,cognitiveRun.id,first,true,(s,f)=>commitCognitiveAnswer(s,cognitiveRun.id,{first:f,eligible:true}),cognitiveRun.mode)}
            onPracticeComplete={()=>recordPractice(cognitiveQuestion,cognitiveRun.id,false,false,s=>commitCognitiveAnswer(s,cognitiveRun.id,{first:false,eligible:false}),cognitiveRun.mode)}/>)}
        </>}
        </PracticePair>
      </section>}
      {screen === 'practice' && <section className="stack" data-screen="practice">
        <h1>✏️ もじ</h1>
        {activePilot==='ao'&&foundationKana&&<div className="panel">
          <h2>⚡ エネルギーかいろ</h2>
          <div className="letter-grid">{circuits.map(([label],i)=><Tap key={label} scrollable
            onClick={()=>start('trace',undefined,false,undefined,i)}>{label}</Tap>)}</div>
        </div>}
        {ranks.map((rank, i) => <div key={i} className="panel">
          <h2>⭐ {i + 1}</h2>
          <div className="letter-grid">{rank.map(char => <Tap key={char} scrollable onClick={() => start('trace', char)}>{char}</Tap>)}</div>
        </div>)}
      </section>}
      {screen === 'sugoroku' && boardRun && board &&
        <SugorokuBoard night={boardRun.journeyRide?.tour==='night'} spatialActive={isSpatial(boardQuestion)} shareActive={isShare(boardQuestion)} gridMapActive={isGridMap(boardQuestion)} storyActive={isStory(boardQuestion)} tier2Active={isTier2(boardQuestion)?boardQuestion.kind:undefined} state={board} worldId={worldFor(boardRun)} save={save} reduced={reduced} opponent={boardOpponent}
          dispatch={action => dispatchSugoroku(boardRun,action)} onFinish={() => finishSugorokuBoard(boardRun)}>
          {boardQuestion && boardLength && <BattleMission weaponLevel={pairProps.weaponLevel} arena={boardArena} key={board.v !== 1 ? `${board.pos}:${boardKind}` : board.pos} question={boardQuestion}
            lessonKey={boardGateId?boardGateId+':'+(boardRun.study?.revision??0):undefined}
            foundationLesson={boardFoundation?attack=><FoundationMission key={boardFoundation.id} plan={boardFoundation.plan} reduced={reduced} voiceAllowed={save.sound&&save.voice}
              firstChoice={boardFoundation.firstChoice} support={boardFoundation.support} kanaAttempt={boardFoundation.kanaAttempt}
              onKanaAttempt={attempt=>update(s=>rememberKanaAttempt(s,boardFoundation.id,attempt))}
              onSupport={support=>update(s=>rememberFoundationSupport(s,'board',boardFoundation.id,support))}
              onChoice={n=>update(s=>rememberFoundationChoice(s,'board',boardFoundation.id,n))}
              onSolve={result=>{
                recordSugorokuAnswer(boardRun,board.solved,boardSlot,false,foundationCharge(result),0,false,result);
                attack(false,foundationCharge(result));
              }}/>:undefined}
            wrapLesson={boardGateId&&!boardFoundation?(child=><AnswerScaffold key={boardGateId} question={boardQuestion}
              interleaveAnswer={foundationKana&&boardQuestion.kind==='mora'}
              guide={boardRun.study?.guide} initial={boardGate} onChange={g=>boardGateChange(boardRun,board.solved,g)}>{child}</AnswerScaffold>):undefined}
            slotId={boardSlot} ordinal={board.solved} spatialInput={boardRun.spatialInput}
            onSpatialProgress={input=>updateBoardSpatial(boardRun,board.solved,input)} shareInput={boardRun.shareInput}
            onShareProgress={input=>updateBoardShare(boardRun,board.solved,input)}
            gridMapInput={boardRun.gridMapInput} onGridMapProgress={input=>updateBoardGridMap(boardRun,board.solved,input)}
            tier2Input={boardRun.tier2Input} onTier2Progress={input=>updateBoardTier2(boardRun,board.solved,input)}
            storyInput={boardRun.storyInput} onStoryProgress={input=>updateBoardStory(boardRun,board.solved,input)} mazeProgress={boardRun.mazeProgress}
            onMazeProgress={boardQuestion.kind==='maze' ? p => updateBoardMaze(boardRun,board.solved,p) : undefined}
            turntableAngle={boardRun.turntableAngle} onTurntableAngle={a=>turnBoard(boardRun,board.solved,a)}
            index={boardIndex} segmentLength={boardLength} variant={boardOpponent}
            robot={robotLook(save)} stars={equippedStars(save)} reduced={reduced} voiceAllowed={save.sound && save.voice} legacyGuidance={legacyGuidance} foundationNumbers={foundationNumbers} foundationKana={foundationKana}
            cognitiveAssisted={boardRun.cognitiveAssisted} onCognitiveAssist={() => markBoardPractice(boardRun,board.solved,'cognitiveAssisted')}
            onCognitiveMiss={() => markBoardPractice(boardRun,board.solved,'cognitiveAssisted')}
            cognitiveUnassessed={boardRun.cognitiveUnassessed} onCognitivePractice={() => markBoardPractice(boardRun,board.solved,'cognitiveUnassessed')}
            onSolve={(first, charge, slips, eligible) => {if(!boardFoundation)recordSugorokuAnswer(boardRun,board.solved,boardSlot, first, charge, slips, eligible);}}
            next={() => advanceSugorokuAnswer(boardRun,board.solved,boardSlot)} finish={() => advanceSugorokuAnswer(boardRun,board.solved,boardSlot)}/>}
        </SugorokuBoard>}
      {screen === 'mission' && mission && visibleMissionQuestion && <BattleMission weaponLevel={pairProps.weaponLevel} arena={mission.arena} key={mission.id} question={visibleMissionQuestion}
        foundationLesson={missionFoundation?attack=><FoundationMission key={missionFoundation.id} plan={missionFoundation.plan} reduced={reduced} voiceAllowed={save.sound&&save.voice}
          onSolve={result=>{solve(false,foundationCharge(result),0,result);attack(false,foundationCharge(result));}}/>:undefined}
        lessonKey={missionStudyId?missionStudyId+':'+(missionGate?.revision??0):undefined}
        wrapLesson={!missionFoundation&&missionStudyId&&offeredMissionQuestion?(child=><AnswerScaffold key={missionStudyId} question={visibleMissionQuestion}
          interleaveAnswer={foundationKana&&visibleMissionQuestion.kind==='mora'}
          guide={missionOffer?.guide} initial={missionGate} onChange={g=>update(s=>updateStudyAttempt(s,activePilot,missionStudyId,offeredMissionQuestion,g,
            {level:missionOffer?.level,guide:missionOffer?.guide,stage:missionOffer?.guide}))}>{child}</AnswerScaffold>):undefined}
        awakenedBoss={awakenedBoss(mission.trip)} index={index} variant={mission.variant} robot={robotLook(save)} stars={equippedStars(save)}
        onSolve={(first,charge,slips)=>{if(!missionFoundation)solve(first,charge,slips);}} next={advance} finish={finishBattle} voiceAllowed={save.sound && save.voice}
        reduced={reduced} legacyGuidance={legacyGuidance} foundationNumbers={foundationNumbers} foundationKana={foundationKana}/>}
      {screen==='journey-retry' && <section className="stack panel" data-screen="journey-retry">
        <h2 role="alert">きろくを ほぞん できなかったよ</h2>
        <Tap data-receipt-retry="" className="gold" onClick={advanceReceipt}>↻ もういちど</Tap>
        <Tap onClick={()=>go('home')}>🏠 きちに かえる</Tap>
      </section>}
      {screen==='saved-gift'&&save.voucherRevealV91&&(() => {
        const {drop,serial}=save.voucherRevealV91;
        return <Capsule automatic key={`${pilotEpoch}:gift:${serial}`} drop={drop} robot={robotLook(save)}
          preview={null} stars={equippedStars(save)} fittedStars={equippedStars({...save,robot:{...save.robot,[drop.category]:drop.index}})}
          weaponLevel={battleStats(save).weaponLv} fittedWeaponLevel={battleStats(save,{...save.robot,[drop.category]:drop.index}).weaponLv}
          reduced={reduced} index={0} total={1}
          equip={()=>saveRef.current.voucherRevealV91?.serial===serial && equipReward(drop)}
          next={()=>{
            if(!isCurrentPilot() || liveScreen.current!==screen || saveRef.current.voucherRevealV91?.serial!==serial) return false;
            if(update(previous=>({...previous,voucherRevealV91:undefined}),true).voucherRevealV91) return false;
            go('home');
            return true;
          }}/>;
      })()}
      {screen === 'capsule' && result && reward && <Capsule automatic={!!save.sugorokuReward?.autoId} key={mission?.id} drop={reward} robot={robotLook(save)}
        preview={null} stars={equippedStars(save)} fittedStars={equippedStars({ ...save,
          robot:{ ...save.robot, [reward.category]:reward.index } })}
        weaponLevel={battleStats(save).weaponLv} fittedWeaponLevel={battleStats(save,{...save.robot,[reward.category]:reward.index}).weaponLv}
        reduced={reduced} index={capsuleIndex} total={result.drops.length}
        equip={() => {
          if (capsuleCursor.current!==capsuleIndex || capsuleEquipped.current ||
              mission?.sugoroku && !ownsReceipt(saveRef.current.sugorokuReward)) return false;
          capsuleEquipped.current=equipReward(reward);
          return capsuleEquipped.current;
        }}
        next={() => {
          if (!isCurrentPilot() || liveScreen.current!==screen || capsuleCursor.current!==capsuleIndex) return false;
          if (capsuleIndex + 1 < result.drops.length) {
            if (mission?.sugoroku && !moveSugorokuReward('capsule',capsuleIndex + 1)) return false;
            setPose(0);
            setRewardCursor(capsuleIndex + 1);
          } else if (mission?.sugoroku) {
            const pending=saveRef.current.sugorokuReward;
            if (pending?.phase!=='capsule' || !ownsReceipt(pending) || pending.capsuleIndex!==capsuleIndex) return false;
            return closePaidPatrol();
          } else {
            capsuleCursor.current=-1;
            go('finish','ミッション クリア！');
          }
          return true;
        }}/>}
      {screen === 'finish' && mission && <section className="finish stack" data-screen="finish">
        <div className="finish-stage"><Stage save={save} reduced={reduced} pose={pose+1}/></div>
        <div className="finish-actions">
          <Tap className="blue finish-replay" label="もういっかい！" onClick={() => {
            const current = saveRef.current;
            if (current.limit !== 0 && current.eyeBreak && !dailyLimitReached(current)) go('break', 'まどの そとの とおくを みて、5 かぞえよう！');
            else if (mission.sugoroku) requestRide(undefined,mission.journeyRide?.tour);
            else start(mission.mode, undefined, true, mission.trip?.enemy === 32 ? -1 : undefined);
          }}>
            <span className="finish-icon" aria-hidden="true">↻</span>
          </Tap>
          {canEquip ? <Tap className="blue reward-equip" onClick={() => equipReward(reward)}>🔧 そうび！</Tap>
            : <Tap className="blue" onClick={() => go('hangar')}>🔧 ロボ</Tap>}
          <Tap className="gold finish-home" label="きち" onClick={() => {
            go('home', 'きちへ おかえり！');
            sound.effect('spark');
          }}>
            <span className="finish-icon" aria-hidden="true">🏠</span>きち
          </Tap>
        </div>
        {mission.sugoroku&&handover}
      </section>}
      {screen === 'journey-break' && <EyeBreak next={()=>requestRide(undefined,restTour)}/>}
      {screen === 'break' && mission && <EyeBreak next={() => mission.sugoroku ? requestRide(undefined,mission.journeyRide?.tour) : start(mission.mode, undefined, true, mission.trip?.enemy === 32 ? -1 : undefined)}/>}
      {screen === 'dock' && <section className="stack dock" data-screen="dock">
        <div className="dock-charge">
          <h1>おやすみ</h1>
          <div className="dock-bed"><Stage save={save} reduced={reduced}/><span aria-hidden="true">💤</span></div>
        </div>
        <div className="dock-next">
          <Tap className="gold full" onClick={() => go('home')}>🏠 きち</Tap>
        </div>
      </section>}
      {screen === 'hangar' && <section className="hangar stack" data-screen="hangar">
        <div className="hangar-preview">
          <View>
            <Hangar3D weaponLevel={battleStats(save).weaponLv} reduced={reduced} robot={robotLook(save)} stars={equippedStars(save)} pose={pose} onPose={doPose}/>
          </View>
        </div>
        <HangarActions>
          <div className="hangar-extras">
            {picker}
            <Tap className="theater-trigger" onClick={() => openTheater(true)}><PlayCue name="movie"/> ガッタイ</Tap>
          </div>
          <details className="titan-roster">
            <summary>⬡ ちょうきょうてき</summary>
            <div className="titan-entries">{titanIds.map(id=>{
              const met = !!save.titanV1?.met[id];
              const form = counterForm(id,battleStats(save));
              const unlocked = titanUnlocked(save,id);
              return <div className="titan-entry" key={id}>
                <Tap className="blue" disabled={!unlocked} onClick={()=>enterTitan(id)} data-titan-enter={id}>
                  <span aria-hidden="true">{unlocked ? titans[id].icon : '🔒'}</span>
                  <b>{unlocked ? titans[id].name : '？？？'}</b>
                  {unlocked && <small>{save.titanV1?.won[id] ? '🏅' : '⬢'.repeat(titanBarriers(save,id)) || '✨'}</small>}
                </Tap>
                {met && <small>{form ?? titans[id].form+' 🔒'}</small>}
                {met && form && <Tap onClick={()=>enterTitan(id,true)}>⚔️ ためしぎり</Tap>}
              </div>;
            })}</div>
          </details>
          <WantedRosterV92 progress={save.wanted} onEnter={(id:BossId)=>{
          if(!isCurrentPilot()||enteringWanted.current||wantedTarget(saveRef.current.wanted)?.id!==id)return;
          if(dailyLimitReached(saveRef.current)){openDock();return;}
          enteringWanted.current=true;
          update(previous=>{const today=withToday(previous);return {...today,tests:today.tests+1,totalTests:today.totalTests+1};});
          go('wanted','',true,stageFor(saveRef.current,station(saveRef.current.distance)));
        }}/>
        <HangarProgressV91 save={save} battleAction={<Tap className="test-trigger" label={dailyLimitReached(save)?'あした':'おためし バトル'} onClick={() => {
            if (dailyLimitReached(saveRef.current)) { speak('あした パトロールで そうじゅう しよう！'); return; }
            update(previous => {
              const today = withToday(previous);
              return { ...today, tests: today.tests + 1, totalTests: today.totalTests + 1 };
            });
            go('test', 'そうじゅう スタート！', false, stageFor(save,here));
          }}>{dailyLimitReached(save) ? '🔒 あした' : <><PlayCue name="duel"/> おためし バトル</>}</Tap>}/>
        </HangarActions>
        <div className="hangar-controls">
          <div className="hangar-tabs">
            <div className="category-grid">{partGroups.map(group=><Tap key={group.title} selected={group===partGroup}
              onClick={()=>chooseCategory(group.keys[0])}><PlayCue name={group.icon}/>{group.title}</Tap>)}</div>
            <div className="hangar-subtabs" role="group" aria-label={partGroup.title}>{partGroup.keys.map(key=>
              <Tap key={key} data-category-tab={key} selected={category===key} onClick={()=>chooseCategory(key)}>
                <PlayCue name={categoryCue[key]}/> {categoryNames[key]}
              </Tap>)}</div>
          </div>
          {partNotice&&<p className="part-notice" role="status">🔒 ぼうけんで みつけよう！</p>}
          <div key={category} className="part-grid" data-category={category}>
            {visibleParts.map(({name, partIndex, unlocked}) => {
              const stars = category === 'emblem' ? 1 : partStars(save, category, partIndex);
              const equipped = category === 'emblem' ? save.robot.emblem === name : save.robot[category] === partIndex;
              return <Tap key={partIndex} scrollable selected={equipped} data-part-locked={!unlocked || undefined}
                label={unlocked?name:name+' ロック'}
                onClick={() => {
                  if (liveScreen.current!=='hangar' || !isCurrentPilot()) return;
                  if (!unlocked) {
                    sound.effect('small');
                    setPartNotice(true);
                    speak('ひみつだよ！');
                    return;
                  }
                  setPartNotice(false);
                  const value=category==='emblem'?name:partIndex;
                  const next=update(previous=>({...previous,robot:{...previous.robot,[category]:value}}),true);
                  if (next.robot[category]!==value) return;
                  setPose(previous => previous + 1);
                  sound.effect('dock');
                  const complete = awakenedSet(next.robot);
                  const text=complete ? lines.awaken(awakenedName(complete)) : lines.equip(name);
                  sound.say(voiceIds(text)?text:'パーツを そうび したぞ！');
                }}>
                <span aria-hidden="true" style={{color: category === 'color' ? paint[partIndex][0] : '#ffdb63'}}>
                  {category === 'color' ? '●' : category==='emblem' ? categoryIcons.emblem : partPictogram[category][partIndex]}
                </span>
                {unlocked ? (category === 'emblem' ? name : shortParts[category][partIndex]) : <small className="part-lock" aria-hidden="true">🔒</small>}
                {equipped && <small className="part-equipped" aria-hidden="true"><PlayCue name="check"/></small>}
                {unlocked && <small className="part-stars">{'★'.repeat(category==='weapon'?progression(save).weaponLevels['weapon:'+partIndex]??1:stars)}</small>}
              </Tap>;
            })}
            {category !== 'emblem' && lockedParts.length > 1 && <button type="button" className="tap part-more"
              aria-expanded={partsExpanded} onClick={event => {
                if (partsExpanded) {
                  const grid = event.currentTarget.parentElement;
                  if (grid) grid.scrollTop = 0;
                  setExpandedParts(undefined);
                } else setExpandedParts(category);
              }}>{partsExpanded ? 'とじる' : <><PlayCue name="lock"/> もっとみる <small>×{lockedParts.length}</small></>}</button>}
          </div>

        </div>
      </section>}
      {screen === 'book' && <section className="stack" data-screen="book">
        <h1>📖　{save.collected.length} / {cards.length}</h1>
        <div className="book-grid">{cards.map(([icon, name, detail], i) =>
          <Tap scrollable key={name} className={save.collected.includes(i) && isBoss(i) ? 'book-card medal' : 'book-card'} onClick={() => { setCard(i); sound.effect('small'); speak(save.collected.includes(i) ? lines.card(name, detail) : 'ひみつだよ！'); }}>
            {save.collected.includes(i) && (isBoss(i) || roster.some(group => group.includes(i)))
              ? <Enemy variant={i}/>
              : <span aria-hidden="true">{save.collected.includes(i) ? icon : '◈'}</span>}
            {save.collected.includes(i) ? cardName(i) : '🔒'}
          </Tap>)}</div>
        {titanIds.some(id=>save.titanV1?.met[id]) && <section className="titan-book">
          <h2>⬡ ちょうきょうてき</h2>
          {titanIds.filter(id=>save.titanV1?.met[id]).map(id=><div key={id}>
            {titans[id].icon} {titans[id].name} {save.titanV1?.won[id] ? '🏅' : ''} <small>{titans[id].form}</small>
          </div>)}
        </section>}
        {card !== undefined && <View><Zukan3D card={card} unlocked={save.collected.includes(card)} reduced={reduced}
          close={() => { setCard(undefined); sound.stopVoice(); sound.effect('small'); }}/></View>}
      </section>}
      {screen === 'parent' && <Parent turnReminder={turnReminder} onTurnReminder={enabled=>{
        setTurnReminder(enabled);
        setReminder(enabled);
      }} classicBattle={classicBattle} onBattleControl={classic => {
        localStorage.setItem(battleControlKey,classic ? 'classic' : 'direct');
        setClassicBattle(classic);
      }} save={parentView.save} update={updateInspectedPilot} reduced={parentView.save.reducedFx||systemReduced}
        pilot={{active:parentView.id,onSelect:inspectPilot,onReset:resetOnDevice,peek:peekPilot,
          onUnlock:()=>{if(parentIsCurrent()) parentUnlocked.current=true;},
          onLock:()=>{
            if(!parentIsCurrent())return;
            parentUnlocked.current=false;
            refreshParent(activePilot,saveRef.current,true);
          },
          onClose:()=>{if(parentIsCurrent()) go('home');},
          onFocus:editFocus,onCancelFocus:id=>editFocus(id)}}/>}
    </main>
    </CogObservationContext.Provider>
    </LessonAudio.Provider>
  </div>;
}
