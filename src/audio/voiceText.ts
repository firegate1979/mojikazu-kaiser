// Speech is played sentence by sentence: each sentence is one pre-recorded clip,
// so variable parts (names, prompts) never get spliced mid-sentence.
export function splitSpeech(text: string): string[] {
  return (text.match(/[^！？。!?]+[！？。!?]*|[！？。!?]+/g) ?? [])
    .map(part => part.replace(/\s+/g, ' ').trim())
    .filter(part => /[^\s！？。!?]/.test(part));
}
