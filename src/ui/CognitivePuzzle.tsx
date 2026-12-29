import type { CognitiveQuestion } from '../learning/cognitive';
import { ComposeMission } from './ComposeMission';
import { MoraMission } from './MoraMission';

type Props = {
  question: CognitiveQuestion;
  voiceAllowed: boolean;
  reduced: boolean;
  foundationKana?: boolean;
  assisted?: boolean;
  compareFrames?: boolean;
  initialStep?: 0|1;
  onStep?: (step:1) => void;
  practiceOnly?: boolean; onPracticeStart?: () => void;
  onFirstAssist: () => void;
  onMiss: () => void;
  onSolve: (first: boolean) => void;
  onPracticeComplete: () => void;
};

export function CognitivePuzzle({question, onSolve, ...other}: Props) {
  const {onPracticeComplete, practiceOnly, onPracticeStart, initialStep, onStep, foundationKana, compareFrames, ...shared} = other;
  return question.kind === 'compose'
    ? <ComposeMission {...shared} compareFrames={compareFrames} question={question} onSolve={onSolve}/>
    : <MoraMission {...shared} question={question} onSolve={onSolve} practiceOnly={practiceOnly} onPracticeStart={onPracticeStart}
        onPracticeComplete={onPracticeComplete} foundationKana={foundationKana} initialStep={initialStep} onStep={onStep}/>;
}
