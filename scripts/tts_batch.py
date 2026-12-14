"""Batch edge-tts synthesis used by generate-voices.mjs. Input: JSON list of jobs."""
import asyncio, json, os, sys
import edge_tts

async def one(job, gate):
    async with gate:
        for attempt in range(5):
            try:
                tmp = job['file'] + '.part'
                await edge_tts.Communicate(job['text'], job['voice'], rate=job['rate'], pitch=job['pitch']).save(tmp)
                if os.path.getsize(tmp) > 0:
                    os.replace(tmp, job['file'])
                    print('ok', os.path.basename(job['file']), job['text'], flush=True)
                    return
            except Exception as error:  # network hiccups: retry
                print('retry', attempt, job['text'], error, flush=True)
            await asyncio.sleep(1 + attempt * 2)
        raise RuntimeError('failed: ' + job['text'])

async def main(path):
    jobs = json.load(open(path, encoding='utf-8'))
    gate = asyncio.Semaphore(6)
    await asyncio.gather(*(one(job, gate) for job in jobs))

asyncio.run(main(sys.argv[1]))
