import { useState } from 'react'
import type { AnswerResult, Game, Item } from '../api'
import Choice from '../games/Choice'
import NumberGame from '../games/NumberGame'
import Word from '../games/Word'
import Order from '../games/Order'
import MapGame from '../games/MapGame'
import Price from '../games/Price'
import Editor from '../games/Editor'
import Story from '../games/Story'
import { bn, GAME_COLOR, GAME_ICON, GAME_RULES } from '../util'
import Summary from './Summary'

/** One game: rules → items one by one → summary. */
export default function Play({ game, onBack, onChanged, onBoard, toast }: { game: Game; onBack: () => void; onChanged: (g: Game) => void; onBoard: () => void; toast: (m: string) => void }) {
  const firstOpen = game.items.findIndex((i) => !i.mine?.done)
  const allDone = firstOpen === -1
  const [items, setItems] = useState<Item[]>(game.items)
  const [idx, setIdx] = useState(allDone ? -2 : firstOpen > 0 ? firstOpen : -1) // -1 rules, -2 summary
  const [score, setScore] = useState(game.score)
  const [current, setCurrent] = useState<AnswerResult | null>(null)

  const done = (r: AnswerResult) => {
    setScore(r.run.score)
    setCurrent(r)
    const list = items.map((it, i) => (i === idx ? { ...it, mine: r.mine, reveal: r.reveal ?? it.reveal } : it))
    setItems(list)
    onChanged({ ...game, items: list, score: r.run.score, done: r.run.done })
  }

  const next = () => {
    setCurrent(null)
    const n = items.findIndex((it, i) => i > idx && !it.mine?.done)
    setIdx(n === -1 ? -2 : n)
  }

  const item = idx >= 0 ? items[idx] : null
  const color = GAME_COLOR[game.key]

  return (
    <div className="play" style={{ ['--g' as string]: color }}>
      <header className="play-top">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="ফিরে যান">
          ←
        </button>
        <div className="play-title">
          <span>{GAME_ICON[game.key]}</span> {game.name}
        </div>
        <div className="play-score" aria-label="স্কোর">
          {bn(score)}
        </div>
      </header>

      {idx >= 0 && (
        <div className="steps" aria-hidden="true">
          {items.map((it, i) => (
            <span key={it.id} data-state={it.mine?.done ? (it.mine.ok ? 'ok' : 'no') : i === idx ? 'now' : ''} />
          ))}
        </div>
      )}

      {idx === -1 && (
        <div className="rules card">
          <div className="rules-icon">{GAME_ICON[game.key]}</div>
          <h2>{game.name}</h2>
          <p className="muted">{game.tag}</p>
          <ul>
            {GAME_RULES[game.key].map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="muted small">আজ {bn(items.length)}টি {game.key === 'story' ? 'গল্প' : game.key === 'editor' ? 'প্রথম পাতা' : game.key === 'word' || game.key === 'number' || game.key === 'order' ? 'ধাঁধা' : 'প্রশ্ন'}</p>
          <button type="button" className="btn primary big" onClick={() => setIdx(0)}>
            শুরু করুন
          </button>
        </div>
      )}

      {item && (
        <div className="card stage" key={item.id}>
          {item.game === 'word' ? (
            <Word item={item} onDone={done} onError={toast} />
          ) : item.game === 'order' ? (
            <Order item={item} onDone={done} onError={toast} />
          ) : item.game === 'map' ? (
            <MapGame item={item} onDone={done} onError={toast} />
          ) : item.game === 'price' ? (
            <Price item={item} onDone={done} onError={toast} />
          ) : item.game === 'editor' ? (
            <Editor item={item} onDone={done} onError={toast} />
          ) : item.game === 'story' ? (
            <Story item={item} onDone={done} onError={toast} />
          ) : item.game === 'number' ? (
            <NumberGame item={item} onDone={done} onError={toast} />
          ) : (
            <Choice item={item} onDone={done} onError={toast} />
          )}
          {(current || item.mine?.done) && (
            <button type="button" className="btn primary big next" onClick={next}>
              {items.some((it, i) => i > idx && !it.mine?.done) ? 'পরেরটি →' : 'ফলাফল দেখুন'}
            </button>
          )}
        </div>
      )}

      {idx === -2 && <Summary game={{ ...game, items, score }} onBack={onBack} onBoard={onBoard} />}
    </div>
  )
}
