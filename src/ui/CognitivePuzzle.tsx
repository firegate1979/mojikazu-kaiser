import type { CognitiveQuestion } from '../learning/cognitive';
import { ComposeMission } from './ComposeMission';
import { MoraMission } from './MoraMission';

type Props = {
  question: CognitiveQuestion;
  voiceAllowed: boolean;
  reduced: boolean;
  assisted?: boolean;
  practiceOnly?: boolean; onPracticeStart?: () => void;
  onFirstAssist: () => void;
  onMiss: () => void;
  onSolve: (first: boolean) => void;
  onPracticeComplete: () => void;
};

export function CognitivePuzzle({question, onSolve, ...other}: Props) {
  const {onPracticeComplete, practiceOnly, onPracticeStart, ...shared} = other;
  return question.kind === 'compose'
    ? <ComposeMission {...shared} question={question} onSolve={onSolve}/>
    : <MoraMission {...shared} question={question} onSolve={onSolve} practiceOnly={practiceOnly} onPracticeStart={onPracticeStart} onPracticeComplete={onPracticeComplete}/>;
}
