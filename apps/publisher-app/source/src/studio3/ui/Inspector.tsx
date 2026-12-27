/** r66 — the settings of what is chosen, on the right (a sheet on phones). */
import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react'
import { BLEEP_SOUNDS, FRAME_SIZES, FRAMES, GRAPHIC_COLORS, GRAPHICS, LOGO_STYLES, LOOK_FILTERS, MUSIC, STICKER_COLORS, SUB_STYLES, WATERMARK_STYLES } from '../../lib/videoEdit/config'
import { autoColour, detachSound, levelVoices, LIGHTS, wholePicture } from '../actions'
import { decodeImage } from '../media'
import { ALL_TRANS, ANIMS, BASIC_SHAPES, CANVASES, DEFAULT_LOOK3, hasBox, hasSource, INFO_COLORS, INFO_KINDS, isAudioType, LEVELS, LOWERS, maxDur, mediaOf, MOTIONS, patchClip, setSpeed, type Clip, type Corner, type MotionId, type View } from '../model'
import { MO_COLORS, moOf, MOGRAPHS } from '../motion'
import { useStudio, type Studio } from '../store'
import { bn, clock, Colour, FilePick, Ic, Num, Pick, Range, Sec, Seg, Toggle, Txt } from './bits'
import { CallPane } from './Call'
import { moClip, TYPE_NAME } from './things'
import { tr } from '../i18n'

const pct = (v: number) => `${bn(v * 100)}%`
const secs = (v: number) => tr('{0} সে.', bn(v, 1))
const CORNERS: { id: Corner; name: string }[] = [
  { id: 'tl', name: 'বাঁ ওপর' },
  { id: 'tr', name: 'ডান ওপর' },
  { id: 'bl', name: 'বাঁ নিচ' },
  { id: 'br', name: 'ডান নিচ' },
]

export function Inspector({ s, focusText, onPreset }: { s: Studio; focusText: number; onPreset: () => void }) {
  const project = useStudio(s, (x) => x.project)
  const sel = useStudio(s, (x) => x.sel)
  if (sel.length > 1) return <Many s={s} n={sel.length} />
  const c = project.clips.find((x) => x.id === sel[0])
  if (!c) return <ProjectPane s={s} onPreset={onPreset} />
  return <ClipPane key={c.id} s={s} c={c} focusText={focusText} />
}

function ProjectPane({ s, onPreset }: { s: Studio; onPreset: () => void }) {
  const p = useStudio(s, (x) => x.project)
  return (
    <div className="insp">
      <h2>{tr('ভিডিওর সেটিংস')}</h2>
      <div className="f">
        <div className="f-top">{tr('ক্যানভাসের মাপ')}</div>
        <div className="ratios">
          {CANVASES.map((c) => (
            <button key={c.id} type="button" className={p.canvas === c.id ? 'on' : ''} aria-pressed={p.canvas === c.id} onClick={() => s.setCanvas(c.id)} data-testid={`canvas-${c.id}`}>
              <i style={{ aspectRatio: `${c.w}/${c.h}` }} />
              <b>{tr(c.name)}</b>
              <small>{tr(c.hint)}</small>
            </button>
          ))}
        </div>
      </div>
      <Colour label={tr('পেছনের রং')} value={p.bg} onChange={(bg) => s.edit((x) => ({ ...x, bg }), 'bg')} />
      <Seg
        label={tr('শব্দের মাত্রা (রেন্ডারের সময়)')}
        value={p.loudness}
        options={[
          { id: '-14', name: tr('সোশ্যাল'), hint: tr('ইউটিউব ও ফেসবুকের জন্য (−১৪ LUFS)') },
          { id: '-16', name: tr('একটু আস্তে'), hint: tr('−১৬ LUFS') },
          { id: 'off', name: tr('যেমন আছে') },
        ]}
        onChange={(loudness) => s.edit((x) => ({ ...x, loudness }))}
      />
      <button type="button" className="btn full" onClick={onPreset}>
        <Ic n="preset" s={16} />{' '}{tr('এই সাজ প্রিসেট করে রাখুন')}</button>
      <button type="button" className="btn full" onClick={() => levelVoices(s)}>
        <Ic n="sound" s={16} />{' '}{tr('সব কণ্ঠ সমান মাত্রায় আনুন')}</button>
      <p className="hint">{tr('কোনো ক্লিপ বা লেখায় চাপলে তার সেটিংস এখানে আসবে।')}</p>
    </div>
  )
}

function Many({ s, n }: { s: Studio; n: number }) {
  return (
    <div className="insp">
      <h2>{tr('{0}টি ক্লিপ বাছাই করা', bn(n))}</h2>
      <p className="hint">{tr('একসাথে টেনে সরাতে, কপি করতে বা মুছতে পারবেন।')}</p>
      <button type="button" className="btn" onClick={() => s.duplicate()}>
        <Ic n="copy" s={16} />{' '}{tr('কপি করুন')}</button>
      {s.hasStyle && (
        <button type="button" className="btn" onClick={() => s.pasteStyle()}>
          <Ic n="brush" s={16} />{' '}{tr('সাজ বসান')}</button>
      )}
      <button type="button" className="btn" onClick={() => void s.work(tr('রং দেখা হচ্ছে'), () => autoColour(s, s.state.sel))}>
        <Ic n="wand" s={16} />{' '}{tr('আলো ও রং নিজে ঠিক করুন')}</button>
      <button type="button" className="btn" onClick={() => s.remove()}>
        <Ic n="trash" s={16} />{' '}{tr('মুছুন')}</button>
    </div>
  )
}

function ClipPane({ s, c, focusText }: { s: Studio; c: Clip; focusText: number }) {
  const project = useStudio(s, (x) => x.project)
  const missing = useStudio(s, (x) => x.missing)
  const set = (d: Partial<Clip>, key = '') => s.patch(c.id, d, key)
  const done = () => s.endGesture()
  const m = mediaOf(project, c)
  const media = c.type === 'video' || c.type === 'image'
  const magnet = project.tracks.find((t) => t.id === c.track)?.magnet
  const cap = maxDur(project, c)
  return (
    <div className="insp" data-testid="inspector">
      <h2>{tr(TYPE_NAME[c.type])}</h2>
      {m && (
        <p className="name" title={m.name}>
          {m.name}
        </p>
      )}
      {m && missing.has(m.id) && (
        <div className="note bad">
          <p>{tr('এই ফাইলটি ফোল্ডারে নেই। বাঁ পাশের “মিডিয়া” থেকে ফাইলটি দেখিয়ে দিন।')}</p>
        </div>
      )}

      <div className="two">
        <button type="button" className="btn sm" title={tr('এই ক্লিপের রং, আকার ও চলন আরেকটিতে বসাতে')} onClick={() => s.copyStyle(c.id)} data-testid="style-copy">
          <Ic n="brush" s={14} />{' '}{tr('সাজ কপি')}</button>
        <button type="button" className="btn sm" onClick={() => s.pasteStyle([c.id])} data-testid="style-paste">{tr('সাজ বসান')}</button>
      </div>

      {c.text && <TextPane s={s} c={c} focusText={focusText} />}
      {c.graphic && <GraphicPane c={c} set={set} focusText={focusText} />}
      {c.mo && <MotionGraphicPane s={s} c={c} set={set} focusText={focusText} />}
      {c.call && <CallPane s={s} c={c} />}
      {c.info && <InfoPane c={c} set={set} focusText={focusText} />}
      {c.lower && (
        <Sec title={tr('লেখা')}>
          <Txt label={tr('নাম')} value={c.lower.text} onChange={(text) => set({ lower: { ...c.lower!, text } }, 'lt')} focusKey={focusText} />
          <Txt label={tr('পরিচয়')} value={c.lower.sub} onChange={(sub) => set({ lower: { ...c.lower!, sub } }, 'ls')} />
          <People s={s} onPick={(text, sub) => set({ lower: { ...c.lower!, text, sub } })} />
          <Pick label={tr('ডিজাইন')} value={c.lower.style} options={LOWERS} onChange={(style) => set({ lower: { ...c.lower!, style } })} />
          <Range label={tr('আকার')} value={c.lower.scale} min={0.6} max={2} step={0.05} show={pct} onChange={(scale) => set({ lower: { ...c.lower!, scale } }, 'lz')} onDone={done} reset={1} />
          <Seg
            label={tr('কোথায়')}
            value={c.lower.pos}
            options={[
              { id: 'bl', name: tr('বাঁ নিচ') },
              { id: 'bc', name: tr('মাঝ নিচ') },
              { id: 'br', name: tr('ডান নিচ') },
              { id: 'tl', name: tr('বাঁ ওপর') },
              { id: 'tr', name: tr('ডান ওপর') },
            ]}
            onChange={(pos) => set({ lower: { ...c.lower!, pos } })}
          />
        </Sec>
      )}
      {c.frame && <FramePane s={s} c={c} set={set} focusText={focusText} />}
      {c.ad && <AdPane s={s} c={c} set={set} focusText={focusText} />}
      {c.subs && <SubsPane s={s} c={c} set={set} />}
      {c.scene && (
        <Sec title={tr('লেখা ও শব্দ')}>
          <Txt label={tr('শিরোনাম')} rows={3} value={c.scene.text} placeholder={project.name} hint={tr('খালি রাখলে প্রজেক্টের নাম আসবে। যেসব দৃশ্যে শিরোনাম নেই, সেখানে দেখা যাবে না।')} onChange={(text) => set({ scene: { ...c.scene!, text } }, 'sc')} focusKey={focusText} />
          <Toggle label={tr('দৃশ্যের শব্দ')} value={c.scene.sfx} onChange={(sfx) => set({ scene: { ...c.scene!, sfx } })} />
        </Sec>
      )}
      {c.brand && (
        <Sec title={c.brand.kind === 'logo' ? tr('লোগো') : tr('ওয়াটারমার্ক')}>
          {c.brand.kind === 'logo' ? (
            <>
              <Seg label={tr('কোন কোণে')} value={c.brand.corner} options={CORNERS} onChange={(corner) => set({ brand: { ...c.brand!, corner } })} />
              <Seg label={tr('ধরন')} value={c.brand.anim} options={LOGO_STYLES} onChange={(anim) => set({ brand: { ...c.brand!, anim } })} />
            </>
          ) : (
            <Seg label={tr('ধরন')} value={c.brand.style} options={WATERMARK_STYLES} onChange={(style) => set({ brand: { ...c.brand!, style } })} />
          )}
          <Range label={tr('আকার')} value={c.brand.size} min={3} max={14} step={0.5} show={(v) => bn(v, 1)} onChange={(size) => set({ brand: { ...c.brand!, size } }, 'bs')} onDone={done} reset={6} />
          {c.brand.anim !== 'static' && c.brand.kind === 'logo' && <Range label={tr('কত পর পর নড়বে')} value={c.brand.every} min={5} max={60} step={1} show={(v) => tr('{0} সে.', bn(v))} onChange={(every) => set({ brand: { ...c.brand!, every } }, 'be')} onDone={done} />}
          {c.brand.kind === 'logo' && <Toggle label={tr('পেছনে সাদা প্লেট')} value={c.brand.plate} onChange={(plate) => set({ brand: { ...c.brand!, plate } })} />}
          {c.brand.kind === 'watermark' && (
            <>
              <Range label={tr('কত স্পষ্ট')} value={c.brand.alpha} min={0.15} max={1} step={0.05} show={pct} onChange={(alpha) => set({ brand: { ...c.brand!, alpha } }, 'ba')} onDone={done} />
              <Range label={tr('কত পর পর জায়গা বদলাবে')} value={c.brand.every} min={5} max={60} step={1} show={(v) => tr('{0} সে.', bn(v))} onChange={(every) => set({ brand: { ...c.brand!, every } }, 'be')} onDone={done} />
              <Toggle label={tr('ওয়েবসাইটের নাম সহ')} value={c.brand.site} onChange={(site) => set({ brand: { ...c.brand!, site } })} />
            </>
          )}
        </Sec>
      )}
      {c.shape && (
        <Sec title={tr('শেপ')}>
          <Colour label={tr('রং')} value={c.shape.color} onChange={(color) => set({ shape: { ...c.shape!, color } }, 'sh')} />
          {!BASIC_SHAPES.some((b) => b.id === c.shape!.kind) && (
            <>
              <div className="sw">
                {STICKER_COLORS.map((x) => (
                  <button key={x} type="button" style={{ background: x }} aria-label={tr('রং {0}', x)} onClick={() => set({ shape: { ...c.shape!, color: x } })} />
                ))}
              </div>
              <Txt label={tr('পাশের লেখা (যেসব চিহ্নে লেখা থাকে)')} value={c.shape.label} onChange={(label) => set({ shape: { ...c.shape!, label } }, 'sl')} />
              <Range label={tr('দিক')} value={c.shape.angle} min={-180} max={180} step={1} show={(v) => `${bn(v)}°`} onChange={(angle) => set({ shape: { ...c.shape!, angle } }, 'sa')} onDone={done} reset={0} />
            </>
          )}
          {['rect', 'ellipse', 'triangle'].includes(c.shape.kind) && <Toggle label={tr('ভেতরে ভরাট')} value={c.shape.filled} onChange={(filled) => set({ shape: { ...c.shape!, filled } })} />}
          {c.shape.kind === 'rect' && <Range label={tr('গোল কোণা')} value={c.radius} min={0} max={0.5} show={pct} onChange={(radius) => set({ radius }, 'ra')} onDone={done} reset={0} />}
        </Sec>
      )}
      {c.blur && (
        <Sec title={tr('ঢাকার ধরন')}>
          <Seg
            value={c.blur.mode}
            options={[
              { id: 'blur', name: tr('ঝাপসা') },
              { id: 'pixel', name: tr('চৌকো') },
            ]}
            onChange={(mode) => set({ blur: { mode } })}
          />
          <p className="hint">{tr('মুখ নড়লে ক্লিপটি কেটে প্রতিটি অংশে জায়গা ঠিক করুন।')}</p>
        </Sec>
      )}

      {media && (
        <Sec title={tr('ছবি বসানো')}>
          <Seg
            label={tr('ছবি কীভাবে বসবে')}
            value={c.fit}
            options={[
              { id: 'blur', name: tr('পুরো ছবি, ঝাপসা পেছন') },
              { id: 'contain', name: tr('পুরো ছবি, ফাঁকা পেছন') },
              { id: 'cover', name: tr('পাশ কেটে ভরাট') },
            ]}
            onChange={(fit) => set({ fit })}
          />
          {c.fit !== 'cover' && !MOTIONS.find((x) => x.id === c.motion)?.keeps && (
            <div className="note">
              <p>{tr('এখনকার নড়াচড়ায় ছবির কিছু পাশ কেটে যায়।')}</p>
              <button type="button" className="btn sm" onClick={() => wholePicture(s, c, true)} data-testid="keep-whole">{tr('পুরো ছবি রাখুন')}</button>
            </div>
          )}
          <Range label={tr('জুম')} value={c.zoom} min={0.3} max={4} show={pct} onChange={(zoom) => set({ zoom }, 'zo')} onDone={done} reset={1} />
          <Range label={tr('ডানে-বাঁয়ে')} value={c.panX} min={-1} max={1} show={pct} onChange={(panX) => set({ panX }, 'px')} onDone={done} reset={0} />
          <Range label={tr('ওপরে-নিচে')} value={c.panY} min={-1} max={1} show={pct} onChange={(panY) => set({ panY }, 'py')} onDone={done} reset={0} />
          <Seg
            label={tr('ঘোরান')}
            value={String(c.turn)}
            options={[
              { id: '0', name: tr('সোজা') },
              { id: '90', name: tr('৯০°') },
              { id: '180', name: tr('১৮০°') },
              { id: '270', name: tr('২৭০°') },
            ]}
            onChange={(v) => set({ turn: Number(v) as Clip['turn'] })}
          />
          {c.follow && <Toggle label={tr('ক্যামেরা মানুষকে অনুসরণ করবে')} value onChange={() => set({ follow: undefined })} />}
          <Toggle label={tr('উল্টো (আয়নার মতো)')} value={c.flip} onChange={(flip) => set({ flip })} />
          <div className="two">
            <button type="button" className="btn sm" onClick={() => set({ x: 0, y: 0, w: 1, h: 1, rot: 0, radius: 0, border: 0 })}>{tr('পুরো পর্দা')}</button>
            <button
              type="button"
              className="btn sm"
              title={tr('কোণায় ছোট ছবি (পিকচার ইন পিকচার)')}
              onClick={() => {
                const cv = CANVASES.find((x) => x.id === project.canvas)!
                const w = cv.w > cv.h ? 0.32 : 0.46
                const h = (w * cv.w) / (m && m.w ? m.w / m.h : 16 / 9) / cv.h
                set({ x: 1 - w - 0.04, y: 1 - h - 0.06, w, h, rot: 0, fit: 'cover', radius: 0.05, border: 0.004, shadow: true, motion: 'still' })
              }}
            >{tr('কোণায় ছোট')}</button>
          </div>
        </Sec>
      )}
      {media && (
        <Sec title={tr('আলো ও রং')} open={c.type === 'image'}>
          <div className="lights" role="group" aria-label={tr('এক চাপে আলো')}>
            {LIGHTS.map((x) => (
              <button key={x.id} type="button" title={tr(x.hint)} onClick={() => set({ look: { ...DEFAULT_LOOK3, ...x.look } })} data-testid={`light-${x.id}`}>
                <i style={{ background: x.dot }} />
                {tr(x.name)}
              </button>
            ))}
          </div>
          <button type="button" className="btn sm" onClick={() => void s.work(tr('রং দেখা হচ্ছে'), () => autoColour(s, [c.id]))} data-testid="auto-colour">
            <Ic n="wand" s={14} />{' '}{tr('আলো ও রং নিজে ঠিক করুন')}</button>
          <Pick label={tr('রঙের ধরন')} value={c.look.filter} options={LOOK_FILTERS} onChange={(filter) => set({ look: { ...c.look, filter } })} />
          <Range label={tr('আলো')} value={c.look.brightness} min={0.5} max={1.6} show={pct} onChange={(brightness) => set({ look: { ...c.look, brightness } }, 'lb')} onDone={done} reset={1} />
          <Range label={tr('কনট্রাস্ট')} value={c.look.contrast} min={0.5} max={1.6} show={pct} onChange={(contrast) => set({ look: { ...c.look, contrast } }, 'lc')} onDone={done} reset={1} />
          <Range label={tr('রঙের গাঢ়তা')} value={c.look.saturation} min={0} max={2} show={pct} onChange={(saturation) => set({ look: { ...c.look, saturation } }, 'ls')} onDone={done} reset={1} />
          <Range label={tr('অন্ধকার অংশ তোলা')} value={c.look.lift} min={0} max={1} show={pct} onChange={(lift) => set({ look: { ...c.look, lift } }, 'li')} onDone={done} reset={0} />
          <Range label={tr('উষ্ণ না ঠান্ডা')} value={c.look.warmth} min={-1} max={1} show={pct} onChange={(warmth) => set({ look: { ...c.look, warmth } }, 'lw')} onDone={done} reset={0} />
          <Range label={tr('কোণা গাঢ় করা')} value={c.look.vignette} min={0} max={1} show={pct} onChange={(vignette) => set({ look: { ...c.look, vignette } }, 'lv')} onDone={done} reset={0} />
          <button type="button" className="btn sm" onClick={() => set({ look: { ...DEFAULT_LOOK3 } })}>{tr('আলো-রং আসল অবস্থায়')}</button>
        </Sec>
      )}
      {media && <MotionPane s={s} c={c} />}
      {media && (
        <Sec title={tr('কোণা, বর্ডার ও ছায়া')} open={false}>
          <Range label={tr('গোল কোণা')} value={c.radius} min={0} max={0.5} show={pct} onChange={(radius) => set({ radius }, 'ra')} onDone={done} reset={0} />
          <Range label={tr('বর্ডার')} value={c.border} min={0} max={0.03} step={0.001} show={(v) => bn(v * 1000)} onChange={(border) => set({ border }, 'bo')} onDone={done} reset={0} />
          {c.border > 0 && <Colour label={tr('বর্ডারের রং')} value={c.borderColor} onChange={(borderColor) => set({ borderColor }, 'bc')} />}
          <Toggle label={tr('ছায়া')} value={c.shadow} onChange={(shadow) => set({ shadow })} />
          <button type="button" className="btn sm" onClick={() => set({ radius: 0, border: 0, shadow: false })}>{tr('আসল অবস্থায়')}</button>
        </Sec>
      )}

      {hasSource(c) && m?.hasAudio && (
        <Sec title={tr('শব্দ')} open={c.type === 'audio' || !!magnet}>
          <Range label={tr('আওয়াজ')} value={c.vol} min={0} max={2} show={pct} onChange={(vol) => set({ vol }, 'vo')} onDone={done} reset={1} />
          <Range label={tr('শুরুতে আস্তে বাড়বে')} value={c.fadeIn} min={0} max={Math.min(5, c.dur / 2)} step={0.1} show={secs} onChange={(fadeIn) => set({ fadeIn }, 'fi')} onDone={done} reset={0} />
          <Range label={tr('শেষে আস্তে কমবে')} value={c.fadeOut} min={0} max={Math.min(5, c.dur / 2)} step={0.1} show={secs} onChange={(fadeOut) => set({ fadeOut }, 'fo')} onDone={done} reset={0} />
          <Seg
            label={tr('কণ্ঠ পরিষ্কার')}
            value={c.clean}
            options={[
              { id: 'off', name: tr('বন্ধ') },
              { id: 'clear', name: tr('পরিষ্কার'), hint: tr('গুমগুম কমে, কথা সামনে আসে') },
              { id: 'strong', name: tr('জোরালো'), hint: tr('মাঠের আওয়াজে, দূরের কথায়') },
            ]}
            onChange={(clean) => set({ clean })}
          />
          <Seg label={tr('পেছনের আওয়াজ কমান')} value={c.denoise} options={LEVELS} onChange={(denoise) => set({ denoise })} />
          <Seg label={tr('পেছনের গান কমান')} value={c.unmusic} options={LEVELS} onChange={(unmusic) => set({ unmusic })} />
          {c.type === 'video' && (
            <button type="button" className="btn sm" onClick={() => detachSound(s, c.id)} data-testid="detach">
              <Ic n="music" s={14} />{' '}{tr('শব্দ আলাদা করুন')}</button>
          )}
          {(c.denoise !== 'off' || c.unmusic !== 'off') && <p className="hint">{tr('আওয়াজ ও গান কমালে কণ্ঠ একটু বদলাতে পারে। শুনে মাত্রা ঠিক করুন।')}</p>}
        </Sec>
      )}
      {(c.type === 'music' || c.type === 'sfx') && (
        <Sec title={tr('শব্দ')}>
          {c.type === 'music' && <Pick label={tr('সুর')} value={c.music!} options={MUSIC} onChange={(music) => set({ music })} />}
          <Range label={tr('আওয়াজ')} value={c.vol} min={0} max={1.5} show={pct} onChange={(vol) => set({ vol }, 'vo')} onDone={done} reset={c.type === 'music' ? 0.35 : 0.8} />
          {c.type === 'music' && (
            <>
              <Toggle label={tr('কথার সময় নিজে কমে যাবে')} value={c.duck} onChange={(duck) => set({ duck })} />
              <Range label={tr('শুরুতে আস্তে বাড়বে')} value={c.fadeIn} min={0} max={6} step={0.1} show={secs} onChange={(fadeIn) => set({ fadeIn }, 'fi')} onDone={done} reset={0.8} />
              <Range label={tr('শেষে আস্তে কমবে')} value={c.fadeOut} min={0} max={8} step={0.1} show={secs} onChange={(fadeOut) => set({ fadeOut }, 'fo')} onDone={done} reset={2} />
            </>
          )}
        </Sec>
      )}

      {c.type === 'progress' && c.progress && (
        <Sec title={tr('দাগের রং')}>
          <Seg
            value={c.progress.color}
            options={[
              { id: 'tri', name: tr('তিন রং') },
              { id: 'red', name: tr('লাল') },
              { id: 'yellow', name: tr('হলুদ') },
              { id: 'blue', name: tr('নীল') },
              { id: 'white', name: tr('সাদা') },
            ]}
            onChange={(color) => set({ progress: { color } })}
          />
        </Sec>
      )}
      {c.bleep && (
        <Sec title={tr('গালি ঢাকা')}>
          <Pick label={tr('কোন শব্দ বাজবে')} value={c.bleep.sound} options={BLEEP_SOUNDS} onChange={(sound) => set({ bleep: { sound } })} />
          <Range label={tr('বিপের আওয়াজ')} value={c.vol} min={0} max={1.5} show={pct} onChange={(vol) => set({ vol }, 'vo')} onDone={done} reset={1} />
          <p className="hint">{tr('এই ক্লিপ যতক্ষণ, ততক্ষণ ভিডিওর কণ্ঠ নেমে যায়। টাইমলাইনে কিনারা টেনে শব্দটির ওপর মিলিয়ে নিন।')}</p>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              s.player.seek(Math.max(0, c.start - 1))
              void s.player.play()
            }}
          >
            <Ic n="play" s={14} fill />{' '}{tr('আগে থেকে শুনুন')}</button>
        </Sec>
      )}

      {hasBox(c) && c.type !== 'blur' && (
        <Sec title={tr('আসা ও যাওয়া')} open={!media}>
          <Pick label={tr('যেভাবে আসবে')} value={c.animIn} options={ANIMS.filter((a) => !a.textOnly || c.type === 'text')} onChange={(animIn) => set({ animIn })} />
          {c.animIn !== 'none' && <Range label={tr('আসতে সময়')} value={c.animInDur} min={0.1} max={3} step={0.1} show={secs} onChange={(animInDur) => set({ animInDur }, 'ai')} onDone={done} reset={0.5} />}
          <Pick label={tr('যেভাবে যাবে')} value={c.animOut} options={ANIMS.filter((a) => !a.textOnly)} onChange={(animOut) => set({ animOut })} />
          {c.animOut !== 'none' && <Range label={tr('যেতে সময়')} value={c.animOutDur} min={0.1} max={3} step={0.1} show={secs} onChange={(animOutDur) => set({ animOutDur }, 'ao')} onDone={done} reset={0.4} />}
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              s.player.seek(c.start)
              void s.player.play()
            }}
          >
            <Ic n="play" s={14} fill />{' '}{tr('চালিয়ে দেখুন')}</button>
        </Sec>
      )}
      {(media || c.type === 'scene') && c.start > 0.05 && (
        <Sec title={tr('ট্রানজিশন')} open={c.trans !== 'none'}>
          <Pick label={tr('এই ক্লিপে ঢোকার সময়')} value={c.trans} options={ALL_TRANS} onChange={(trans) => set({ trans })} />
          {c.trans !== 'none' && <Range label={tr('সময়')} value={c.transDur} min={0.3} max={1.5} step={0.1} show={secs} onChange={(transDur) => set({ transDur }, 'td')} onDone={done} reset={0.6} />}
        </Sec>
      )}

      <Sec title={tr('সময় ও মাপ')} open={c.type === 'video' || c.type === 'audio'}>
        <div className="nums">
          <Num label={tr('কতক্ষণ')} unit={tr('সে.')} value={c.dur} min={0.2} max={cap} onChange={(dur) => s.edit((p) => patchClip(p, c.id, { dur: Math.min(dur, freeUntil(s, c) - c.start) }))} />
          {!isAudioType(c.type) && <Num label={tr('দেখা যাবে')} unit="%" digits={0} value={c.opacity * 100} min={0} max={100} onChange={(v) => set({ opacity: v / 100 })} />}
          {hasBox(c) && (
            <>
              <Num label={tr('বাঁ থেকে')} unit="%" value={c.x * 100} onChange={(v) => set({ x: v / 100 })} />
              <Num label={tr('ওপর থেকে')} unit="%" value={c.y * 100} onChange={(v) => set({ y: v / 100 })} />
              <Num label={tr('চওড়া')} unit="%" min={1} max={600} value={c.w * 100} onChange={(v) => set({ w: v / 100, ...(moOf(c.mo?.id)?.ar ? { h: (c.h * v) / 100 / c.w } : {}) })} />
              {c.type !== 'text' && c.type !== 'graphic' && !moOf(c.mo?.id)?.ar && <Num label={tr('উঁচু')} unit="%" min={0.5} max={600} value={c.h * 100} onChange={(v) => set({ h: v / 100 })} />}
              {c.type !== 'blur' && c.type !== 'graphic' && c.type !== 'info' && <Num label={tr('ঘোরানো')} unit="°" min={-180} max={180} value={c.rot} onChange={(rot) => set({ rot })} />}
            </>
          )}
        </div>
        {hasBox(c) && <SizeSlider s={s} c={c} />}
        {hasSource(c) && (
          <>
            <Range label={tr('গতি')} value={c.speed} min={0.25} max={4} step={0.05} show={(v) => `${bn(v, 2)}×`} onChange={(v) => s.edit((p) => setSpeed(p, c.id, v), `sp:${c.id}`)} onDone={done} reset={1} />
            {c.speed !== 1 && <p className="hint">{tr('গতি বদলালে কণ্ঠও মোটা বা চিকন শোনাবে। দরকারে আওয়াজ ০ করে দিন।')}</p>}
          </>
        )}
      </Sec>
    </div>
  )
}

/** Bigger or smaller round its own middle, words and all. */
function SizeSlider({ s, c }: { s: Studio; c: Clip }) {
  // measured from the size it had when the panel opened, so the slider always starts in the middle
  const [base] = useState(() => ({ w: c.w, h: c.h, size: c.text?.size ?? 0 }))
  const k = c.w / base.w
  return (
    <Range
      label={tr('ছোট-বড়')}
      value={Math.min(3, Math.max(0.3, k))}
      min={0.3}
      max={3}
      step={0.02}
      show={pct}
      reset={1}
      onDone={() => s.endGesture()}
      onChange={(z) => {
        const w = base.w * z
        const h = base.h * z
        s.patch(c.id, (x) => ({ w, h, x: x.x + (x.w - w) / 2, y: x.y + (x.h - h) / 2, ...(x.text ? { text: { ...x.text, size: Math.min(0.6, Math.max(0.01, base.size * z)) } } : {}) }), 'size')
      }}
    />
  )
}

/** Where the next clip of the row begins (the main row makes room by itself). */
function freeUntil(s: Studio, c: Clip) {
  if (s.p.tracks.find((t) => t.id === c.track)?.magnet) return Infinity
  return Math.min(Infinity, ...s.p.clips.filter((x) => x.track === c.track && x.id !== c.id && x.start >= c.start).map((x) => x.start))
}

type SetClip = (d: Partial<Clip>, key?: string) => void

function TextPane({ s, c, focusText }: { s: Studio; c: Clip; focusText: number }) {
  const t = c.text!
  const set = (d: Partial<typeof t>, key = '') => s.patch(c.id, (x) => ({ text: { ...x.text!, ...d } }), key)
  const done = () => s.endGesture()
  return (
    <Sec title={tr('লেখা')}>
      <Txt label={tr('কী লেখা থাকবে')} rows={3} value={t.text} onChange={(text) => set({ text }, 'tx')} focusKey={focusText} hint={tr('**দুই তারার মাঝের** শব্দ আলাদা রঙে আসে।')} />
      <Seg
        label={tr('হরফ')}
        value={t.font}
        options={[
          { id: 'sans', name: tr('সাধারণ') },
          { id: 'display', name: tr('শিরোনাম') },
        ]}
        onChange={(font) => set({ font })}
      />
      <Range label={tr('আকার')} value={t.size} min={0.02} max={0.3} step={0.002} show={(v) => bn(v * 1000)} onChange={(size) => set({ size }, 'ts')} onDone={done} />
      <Seg
        label={tr('সারি')}
        value={t.align}
        options={[
          { id: 'left', name: tr('বাঁয়ে') },
          { id: 'center', name: tr('মাঝে') },
          { id: 'right', name: tr('ডানে') },
        ]}
        onChange={(align) => set({ align })}
      />
      <Colour label={tr('লেখার রং')} value={t.color} onChange={(color) => set({ color }, 'tc')} />
      {t.text.includes('**') && <Colour label={tr('আলাদা শব্দের রং')} value={t.accent} onChange={(accent) => set({ accent }, 'ta')} />}
      <Toggle label={tr('পেছনে পট্টি')} value={t.bgOn} onChange={(bgOn) => set({ bgOn })} />
      {t.bgOn && (
        <>
          <Colour label={tr('পট্টির রং')} value={t.bg} onChange={(bg) => set({ bg }, 'tb')} />
          <Toggle label={tr('প্রতি লাইনে আলাদা পট্টি')} value={t.bgPerLine} onChange={(bgPerLine) => set({ bgPerLine })} />
          <Range label={tr('পট্টির গোল কোণা')} value={t.radius} min={0} max={1} show={pct} onChange={(radius) => set({ radius }, 'tr')} onDone={done} />
        </>
      )}
      <Range label={tr('বর্ডার')} value={t.strokeW} min={0} max={0.2} step={0.005} show={(v) => bn(v * 100)} onChange={(strokeW) => set({ strokeW }, 'tw')} onDone={done} reset={0} />
      {t.strokeW > 0 && <Colour label={tr('বর্ডারের রং')} value={t.stroke} onChange={(stroke) => set({ stroke }, 'tk')} />}
      <Toggle label={tr('মোটা হরফ')} value={t.bold} onChange={(bold) => set({ bold })} />
      {!t.bgOn && <Toggle label={tr('ছায়া')} value={t.shadow} onChange={(shadow) => set({ shadow })} />}
      <Range label={tr('লাইনের ফাঁক')} value={t.lineH} min={1} max={2.2} step={0.02} show={(v) => bn(v, 2)} onChange={(lineH) => set({ lineH }, 'tl')} onDone={done} reset={1.28} />
    </Sec>
  )
}

function GraphicPane({ c, set, focusText }: { c: Clip; set: SetClip; focusText: number }) {
  const g = c.graphic!
  const info = GRAPHICS.find((x) => x.id === g.kind)!
  const up = (d: Partial<typeof g>, key = '') => set({ graphic: { ...g, ...d } }, key)
  return (
    <Sec title={tr(info.name)}>
      <Txt label={tr(info.labels.text)} rows={g.text.length > 40 || g.kind === 'ticker' ? 3 : 2} value={g.text} onChange={(text) => up({ text }, 'gt')} focusKey={focusText} />
      {info.labels.sub && <Txt label={tr(info.labels.sub)} value={g.sub} onChange={(sub) => up({ sub }, 'gs')} />}
      <div className="nums">
        {info.labels.value && <Num label={tr(info.labels.value)} value={g.value} digits={2} onChange={(value) => up({ value })} />}
        {info.labels.value2 && <Num label={tr(info.labels.value2)} value={g.value2} digits={2} onChange={(value2) => up({ value2 })} />}
      </div>
      <div className="f">
        <div className="f-top">{tr('রং')}</div>
        <div className="sw">
          {GRAPHIC_COLORS.map((x) => (
            <button key={x.id} type="button" title={tr(x.name)} aria-label={tr(x.name)} aria-pressed={g.color === x.id} className={g.color === x.id ? 'on' : ''} style={{ background: x.hex }} onClick={() => up({ color: x.id })} />
          ))}
        </div>
      </div>
    </Sec>
  )
}

function MotionGraphicPane({ s, c, set, focusText }: { s: Studio; c: Clip; set: SetClip; focusText: number }) {
  const g = c.mo!
  const def = moOf(g.id)!
  const up = (d: Partial<typeof g>, key = '') => set({ mo: { ...g, ...d } }, key)
  const same = MOGRAPHS.filter((m) => m.group === def.group)
  return (
    <Sec title={tr(def.name)}>
      {def.ask.text && <Txt label={tr(def.ask.text)} rows={def.text.includes('\n') ? 4 : 2} value={g.text} onChange={(text) => up({ text }, 'mt')} focusKey={focusText} />}
      {def.ask.sub && <Txt label={tr(def.ask.sub)} rows={def.sub.includes('\n') ? 2 : undefined} value={g.sub} onChange={(sub) => up({ sub }, 'ms')} />}
      {(def.ask.value || def.ask.value2) && (
        <div className="nums">
          {def.ask.value && <Num label={tr(def.ask.value)} value={g.value} digits={2} onChange={(value) => up({ value })} />}
          {def.ask.value2 && <Num label={tr(def.ask.value2)} value={g.value2} digits={2} onChange={(value2) => up({ value2 })} />}
        </div>
      )}
      <Colour label={tr('রং')} value={g.color} onChange={(color) => up({ color }, 'mc')} />
      <div className="sw">
        {MO_COLORS.map((x) => (
          <button key={x} type="button" style={{ background: x }} aria-label={tr('রং {0}', x)} aria-pressed={g.color === x} className={g.color === x ? 'on' : ''} onClick={() => up({ color: x })} />
        ))}
      </div>
      {def.sfx && <Toggle label={tr('সঙ্গে শব্দ বাজবে')} value={g.sound} onChange={(sound) => up({ sound })} />}
      <Pick
        label={tr('একই লেখায় অন্য ডিজাইন')}
        value={g.id}
        options={same}
        onChange={(id) => {
          const m = moOf(id)!
          const fresh = moClip(id, s.p, { text: m.ask.text && g.text !== def.text ? g.text : m.text, sub: m.ask.sub && g.sub !== def.sub ? g.sub : m.sub, value: m.ask.value && g.value !== def.value ? g.value : m.value, value2: m.ask.value2 && g.value2 !== def.value2 ? g.value2 : m.value2, sound: g.sound })
          set({ mo: fresh.mo, x: fresh.x, y: fresh.y, w: fresh.w, h: fresh.h })
        }}
      />
      <button
        type="button"
        className="btn sm"
        onClick={() => {
          s.player.seek(c.start)
          void s.player.play()
        }}
      >
        <Ic n="play" s={14} fill />{' '}{tr('চালিয়ে দেখুন')}</button>
    </Sec>
  )
}

function InfoPane({ c, set, focusText }: { c: Clip; set: SetClip; focusText: number }) {
  const g = c.info!
  const up = (d: Partial<typeof g>, key = '') => set({ info: { ...g, ...d } }, key)
  const table = g.kind === 'table'
  const words = g.kind === 'steps' || g.kind === 'list'
  return (
    <Sec title={tr('ইনফোগ্রাফিক')}>
      <Pick label={tr('ধরন')} value={g.kind} options={INFO_KINDS} onChange={(kind) => up({ kind })} />
      <Txt label={tr('শিরোনাম')} value={g.title} onChange={(title) => up({ title }, 'it')} />
      <Txt
        label={tr('তথ্য')}
        rows={7}
        value={g.rows}
        onChange={(rows) => up({ rows }, 'ir')}
        focusKey={focusText}
        hint={table ? tr('প্রতি লাইনে এক সারি, ঘরগুলো | দিয়ে আলাদা। প্রথম লাইন শিরোনাম।') : g.kind === 'list' ? tr('প্রতি লাইনে একটি পয়েন্ট।') : words ? tr('প্রতি লাইনে: সময় | কী ঘটল') : tr('প্রতি লাইনে: নাম | সংখ্যা')}
      />
      {!table && !words && (
        <Txt label={tr('একক (টাকা, %, জন)')} value={g.unit} onChange={(unit) => up({ unit }, 'iu')} />
      )}
      <Range label={tr('শিরোনামের আকার')} value={g.titleScale} min={0.5} max={2.5} step={0.05} show={pct} onChange={(titleScale) => up({ titleScale }, 'iz')} reset={1} />
      <Range label={tr('ভেতরের লেখার আকার')} value={g.textScale} min={0.5} max={2.5} step={0.05} show={pct} onChange={(textScale) => up({ textScale }, 'iw')} reset={1} />
      <Txt label={tr('সূত্র')} value={g.source} placeholder={tr('যেমন: বিবিএস')} onChange={(source) => up({ source }, 'is')} />
      {g.kind !== 'donut' && (
        <div className="f">
          <div className="f-top">{tr('রং')}</div>
          <div className="sw">
            {[...INFO_COLORS, '#C8102E'].map((x) => (
              <button key={x} type="button" aria-label={tr('রং {0}', x)} aria-pressed={g.color === x} className={g.color === x ? 'on' : ''} style={{ background: x }} onClick={() => up({ color: x })} />
            ))}
          </div>
        </div>
      )}
      <Toggle label={tr('গাঢ় কার্ড')} value={g.dark} onChange={(dark) => up({ dark })} />
    </Sec>
  )
}

function FramePane({ s, c, set, focusText }: { s: Studio; c: Clip; set: SetClip; focusText: number }) {
  const f = c.frame!
  const up = (d: Partial<typeof f>, key = '') => set({ frame: { ...f, ...d } }, key)
  return (
    <Sec title={tr('নিউজ ফ্রেম')}>
      <Pick label={tr('ডিজাইন')} value={f.id} options={FRAMES} onChange={(id) => up({ id })} />
      <Txt label={tr('শিরোনাম')} rows={3} value={f.title} onChange={(title) => up({ title }, 'ft')} focusKey={focusText} />
      <Range label={tr('শিরোনামের আকার')} value={f.titleScale} min={0.7} max={2} show={pct} onChange={(titleScale) => up({ titleScale }, 'fs')} reset={1} />
      <Seg
        label={tr('শিরোনামের হরফ')}
        value={f.titleFont}
        options={[
          { id: 'sans', name: tr('সাধারণ') },
          { id: 'display', name: tr('মোটা শিরোনাম') },
        ]}
        onChange={(titleFont) => up({ titleFont })}
      />
      <Txt label={tr('ছোট শিরোনাম (জেলা, বিভাগ)')} value={f.kicker} onChange={(kicker) => up({ kicker }, 'fk')} />
      <Seg
        label={tr('শিরোনাম কোথায়')}
        value={f.titlePos}
        options={[
          { id: 'top', name: tr('ওপরে') },
          { id: 'bottom', name: tr('নিচে') },
        ]}
        onChange={(titlePos) => up({ titlePos })}
      />
      <Seg
        label={tr('ব্যাজ')}
        value={f.badgeMode}
        options={[
          { id: 'auto', name: tr('ফ্রেমের') },
          { id: 'custom', name: tr('নিজের') },
          { id: 'off', name: tr('নেই') },
        ]}
        onChange={(badgeMode) => up({ badgeMode })}
      />
      {f.badgeMode === 'custom' && <Txt label={tr('ব্যাজের লেখা')} value={f.badge} onChange={(badge) => up({ badge }, 'fb')} />}
      <Seg
        label={tr('নিচের পট্টি')}
        value={f.footer}
        options={[
          { id: 'ticker', name: tr('টিকার') },
          { id: 'brand', name: tr('ওয়েবসাইট') },
          { id: 'ad-text', name: tr('বিজ্ঞাপন (লেখা)') },
          { id: 'ad-image', name: tr('বিজ্ঞাপন (ব্যানার)') },
          { id: 'none', name: tr('নেই') },
        ]}
        onChange={(footer) => up({ footer })}
      />
      {f.footer === 'ticker' && <Txt label={tr('টিকারের খবর')} rows={3} value={f.ticker} hint={tr('খালি রাখলে শিরোনামটি চলবে। কয়েকটি খবর | দিয়ে আলাদা করুন।')} onChange={(ticker) => up({ ticker }, 'fi')} />}
      {f.footer === 'ad-text' && <Txt label={tr('বিজ্ঞাপনের লেখা')} value={f.adText} onChange={(adText) => up({ adText }, 'fa')} />}
      {f.footer === 'ad-image' && (
        <>
          <FilePick ads s={s} label={tr('ব্যানারের ছবি')} kinds={['image']} value={f.adMedia} onChange={(adMedia) => up({ adMedia })} />
          <p className="hint">{tr('লম্বাটে ব্যানার (যেমন ১৯২০×২০০) সবচেয়ে ভালো বসে। ছবি কাটা হয় না।')}</p>
        </>
      )}
      <Pick label={tr('পট্টির মাপ')} value={f.size} options={FRAME_SIZES} onChange={(size) => up({ size })} />
      <Range label={tr('ওপরের পট্টি উঁচু')} value={f.top} min={1} max={2} step={0.05} show={pct} onChange={(top) => up({ top }, 'fu')} reset={1} />
      <Range label={tr('নিচের পট্টি উঁচু')} value={f.bottom} min={1} max={2} step={0.05} show={pct} onChange={(bottom) => up({ bottom }, 'fd')} reset={1} />
      <Seg
        label={tr('নড়াচড়া')}
        value={f.motion}
        options={[
          { id: 'lively', name: tr('প্রাণবন্ত') },
          { id: 'calm', name: tr('শান্ত') },
        ]}
        onChange={(motion) => up({ motion })}
      />
      <Toggle label={tr('তারিখ')} value={f.date} onChange={(date) => up({ date })} />
      <Toggle label={tr('ভিডিও ফ্রেমের ভেতরে বসবে')} hint={tr('বন্ধ করলে ভিডিও পুরো পর্দায় থাকে, ফ্রেম তার ওপরে')} value={f.inset} onChange={(inset) => up({ inset })} />
    </Sec>
  )
}

function AdPane({ s, c, set, focusText }: { s: Studio; c: Clip; set: SetClip; focusText: number }) {
  const a = c.ad!
  const up = (d: Partial<typeof a>, key = '') => set({ ad: { ...a, ...d } }, key)
  return (
    <Sec title={tr('কোণার বিজ্ঞাপন')}>
      <FilePick ads s={s} label={tr('ছবি বা ছোট ভিডিও')} kinds={['image', 'video']} value={c.media ?? ''} empty={tr('শুধু লেখা')} onChange={(media) => set({ media: media || undefined })} />
      <Txt label={tr('লেখা')} value={a.text} placeholder={tr('বিজ্ঞাপনদাতার নাম')} onChange={(text) => up({ text }, 'at')} focusKey={focusText} />
      <Txt label={tr('ছোট লেখা')} value={a.sub} placeholder={tr('ফোন বা ঠিকানা')} onChange={(sub) => up({ sub }, 'as')} />
      {c.media && a.text && <Range label={tr('ছবি ও লেখা পালা করে বদলাবে')} value={a.swap} min={2} max={15} step={0.5} show={secs} onChange={(swap) => up({ swap }, 'aw')} reset={4} />}
      <Seg label={tr('কোন কোণে')} value={a.corner} options={CORNERS} onChange={(corner) => up({ corner })} />
      <Range label={tr('আকার')} value={a.size} min={4} max={24} step={0.5} show={(v) => bn(v, 1)} onChange={(size) => up({ size }, 'az')} />
      <Seg
        label={tr('কখন দেখাবে')}
        value={a.show}
        options={[
          { id: 'always', name: tr('সব সময়') },
          { id: 'cycle', name: tr('মাঝে মাঝে') },
        ]}
        onChange={(show) => up({ show })}
      />
      {a.show === 'cycle' && (
        <div className="nums">
          <Num label={tr('কত পর পর')} unit={tr('সে.')} digits={0} min={10} max={300} value={a.every} onChange={(every) => up({ every })} />
          <Num label={tr('কতক্ষণ থাকবে')} unit={tr('সে.')} digits={0} min={3} max={120} value={a.stay} onChange={(stay) => up({ stay })} />
        </div>
      )}
      <Seg
        label={tr('বদলানোর ধরন')}
        value={a.anim}
        options={[
          { id: 'flip', name: tr('উল্টে') },
          { id: 'roll', name: tr('গড়িয়ে') },
          { id: 'fade', name: tr('মিলিয়ে') },
        ]}
        onChange={(anim) => up({ anim })}
      />
      <Colour label={tr('লেখার প্লেটের রং')} value={a.accent} onChange={(accent) => up({ accent }, 'ac')} />
      <Toggle label={tr('পেছনে প্লেট')} value={a.plate} onChange={(plate) => up({ plate })} />
      <Toggle label={tr('“বিজ্ঞাপন” লেখা থাকবে')} hint={tr('পাঠকের কাছে স্বচ্ছ থাকতে চালু রাখুন')} value={a.label} onChange={(label) => up({ label })} />
    </Sec>
  )
}

function SubsPane({ s, c, set }: { s: Studio; c: Clip; set: SetClip }) {
  const u = c.subs!
  const up = (d: Partial<typeof u>, key = '') => set({ subs: { ...u, ...d } }, key)
  const line = (i: number, d: Partial<(typeof u.items)[number]>, key = '') => up({ items: u.items.map((x, j) => (j === i ? { ...x, ...d } : x)) }, key)
  return (
    <Sec title={tr('সাবটাইটেল')}>
      <Seg label={tr('ধরন')} value={u.style} options={SUB_STYLES} onChange={(style) => up({ style })} />
      <Range label={tr('লেখার আকার')} value={u.size} min={0.6} max={2} step={0.05} show={pct} onChange={(size) => up({ size }, 'uz')} reset={1} />
      <div className="nums">
        <button type="button" className="btn sm" onClick={() => up({ items: u.items.map((x) => ({ ...x, at: Math.max(0, x.at - 0.2), end: Math.max(0.2, x.end - 0.2) })) })}>{tr('সব ০.২ সে. আগে')}</button>
        <button type="button" className="btn sm" onClick={() => up({ items: u.items.map((x) => ({ ...x, at: x.at + 0.2, end: x.end + 0.2 })) })}>{tr('সব ০.২ সে. পরে')}</button>
      </div>
      <ul className="lines">
        {u.items.slice(0, 300).map((x, i) => (
          <li key={i}>
            <button type="button" className="val" title={tr('এই সময়ে যান')} onClick={() => s.player.seek(c.start + x.at + 0.05)}>
              {clock(c.start + x.at, true)}
            </button>
            <input value={x.text} aria-label={tr('সাবটাইটেল {0}', bn(i + 1))} onChange={(e) => line(i, { text: e.target.value }, `ul${i}`)} />
            <button type="button" className="ib" title={tr('লাইনটি বাদ')} aria-label={tr('লাইনটি বাদ')} onClick={() => up({ items: u.items.filter((_, j) => j !== i) })}>
              <Ic n="x" s={14} />
            </button>
          </li>
        ))}
      </ul>
    </Sec>
  )
}

/** Names saved in the newsroom: guests, officials, correspondents. */
function People({ s, onPick }: { s: Studio; onPick: (name: string, role: string) => void }) {
  const api = s.shared.api
  const list = [...(api?.people ?? []), ...(api?.reporters ?? [])]
  if (!list.length) return null
  return (
    <label className="f">
      <span className="f-top">{tr('সেভ করা নাম')}</span>
      <select
        value=""
        onChange={(e) => {
          const p = list[Number(e.target.value)]
          if (p) onPick(p.name, p.role)
        }}
      >
        <option value="" disabled>{tr('তালিকা থেকে নিন')}</option>
        {list.map((p, i) => (
          <option key={i} value={i}>
            {p.name}
            {p.role ? `, ${p.role}` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}

// ---- picture → video ----

function MotionPane({ s, c }: { s: Studio; c: Clip }) {
  const set = (d: Partial<Clip>, key = '') => s.patch(c.id, d, key)
  const canvas = useStudio(s, (x) => x.project.canvas)
  const show = () => {
    s.player.seek(c.start)
    void s.player.play()
  }
  const pick = (motion: MotionId) => {
    set({ motion, ...(motion === 'parts' && !c.parts.length ? { parts: [{ x: 0.3, y: 0.35, z: 2.2 }, { x: 0.7, y: 0.6, z: 2.2 }] } : {}) })
    if (motion !== 'custom' && motion !== 'parts') show()
  }
  const cv = CANVASES.find((x) => x.id === canvas)!
  return (
    <Sec title={c.type === 'image' ? tr('ছবি থেকে ভিডিও') : tr('ক্যামেরার নড়াচড়া')} open={c.type === 'image'}>
      <div className="motions" role="group" aria-label={tr('নড়াচড়ার ধরন')}>
        {MOTIONS.map((m) => (
          <button key={m.id} type="button" title={tr(m.hint)} aria-pressed={c.motion === m.id} className={c.motion === m.id ? 'on' : ''} onClick={() => pick(m.id)} data-testid={`motion-${m.id}`}>
            <i className={`mo mo-${m.id}`}>
              <b />
            </i>
            {tr(m.name)}
            {m.keeps && m.id !== 'still' && <small>{tr('কাটে না')}</small>}
          </button>
        ))}
      </div>
      {(c.motion === 'custom' || c.motion === 'parts') && <ViewPicker key={c.motion} s={s} c={c} boxAr={(c.w * cv.w) / (c.h * cv.h)} />}
      <button type="button" className="btn sm" onClick={show}>
        <Ic n="play" s={14} fill />{' '}{tr('চালিয়ে দেখুন')}</button>
      <p className="hint">{tr('নড়াচড়া ধীর করতে টাইমলাইনে ক্লিপটি লম্বা করুন।')}</p>
    </Sec>
  )
}

/** The picture with the camera's stops drawn on it: drag a box to move it, its corner to zoom. */
function ViewPicker({ s, c, boxAr }: { s: Studio; c: Clip; boxAr: number }) {
  const m = mediaOf(s.p, c)!
  const cv = useRef<HTMLCanvasElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const [on, setOn] = useState(0)
  const parts = c.motion === 'parts'
  const views: View[] = parts ? c.parts : [c.from, c.to]
  const strip = useStudio(s, (x) => x.strips[m.id])
  useEffect(() => {
    const f = s.bank.files.get(m.id)
    if (!f || !cv.current) return
    let gone = false
    const g = cv.current.getContext('2d')!
    const paint = (src: CanvasImageSource, sx: number, sw: number, sh: number) => {
      if (gone || !cv.current) return
      cv.current.width = 480
      cv.current.height = Math.round((480 * m.h) / Math.max(1, m.w))
      g.drawImage(src, sx, 0, sw, sh, 0, 0, cv.current.width, cv.current.height)
    }
    if (m.kind === 'image') void decodeImage(f).then(({ bmp }) => {
      paint(bmp, 0, bmp.width, bmp.height)
      bmp.close()
    })
    else if (strip) {
      const i = new Image()
      i.onload = () => paint(i, 0, strip.cell, i.naturalHeight)
      i.src = strip.url
    }
    return () => {
      gone = true
    }
  }, [s, m, strip])

  const ar = m.w / Math.max(1, m.h)
  // size of the seen part at zoom 1, as fractions of the picture ("cover" sees less than all of it)
  const cover = c.fit === 'cover' || Math.abs(ar - boxAr) < 0.02
  const seen = cover ? { w: Math.min(1, boxAr / ar), h: Math.min(1, ar / boxAr) } : { w: Math.max(1, boxAr / ar), h: Math.max(1, ar / boxAr) }
  const rect = (v: View) => {
    const w = Math.min(1, seen.w / v.z)
    const h = Math.min(1, seen.h / v.z)
    return { w, h, x: Math.min(1 - w, Math.max(0, v.x - w / 2)), y: Math.min(1 - h, Math.max(0, v.y - h / 2)) }
  }
  const put = (i: number, v: View, key: string) => {
    if (parts) s.patch(c.id, (x) => ({ parts: x.parts.map((p, j) => (j === i ? v : p)) }), key)
    else s.patch(c.id, i ? { to: v } : { from: v }, key)
  }
  const drag = (e: RPE<HTMLElement>, i: number, zoom: boolean) => {
    e.preventDefault()
    e.stopPropagation()
    setOn(i)
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const b = area.current!.getBoundingClientRect()
    const v0 = views[i]
    const r0 = rect(v0)
    const x0 = e.clientX
    const y0 = e.clientY
    const key = `view${performance.now()}`
    const move = (p: PointerEvent) => {
      const dx = (p.clientX - x0) / b.width
      const dy = (p.clientY - y0) / b.height
      if (zoom) put(i, { ...v0, z: Math.min(8, Math.max(1, seen.w / Math.max(0.05, Math.min(seen.w, r0.w + dx * 2)))) }, key)
      else put(i, { ...v0, x: Math.min(1 - r0.w / 2, Math.max(r0.w / 2, r0.x + r0.w / 2 + dx)), y: Math.min(1 - r0.h / 2, Math.max(r0.h / 2, r0.y + r0.h / 2 + dy)) }, key)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      s.endGesture()
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  return (
    <div className="vp">
      <div className="vp-pic" ref={area} style={{ aspectRatio: `${m.w}/${m.h}` }}>
        <canvas ref={cv} />
        {views.map((v, i) => {
          const r = rect(v)
          return (
            <div key={i} className={`vp-box ${on === i ? 'on' : ''}`} style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} onPointerDown={(e) => drag(e, i, false)}>
              <b>{parts ? bn(i + 1) : i ? tr('শেষ') : tr('শুরু')}</b>
              <i onPointerDown={(e) => drag(e, i, true)} />
            </div>
          )
        })}
      </div>
      <p className="hint">{parts ? tr('বাক্স টেনে দেখানোর জায়গা ঠিক করুন, কোণা টেনে ছোট-বড় করুন। ক্যামেরা ১, ২, ৩ ধরে যাবে।') : tr('শুরু ও শেষের বাক্স টেনে বসান, কোণা টেনে জুম ঠিক করুন।')}</p>
      {parts && (
        <div className="two">
          <button type="button" className="btn sm" disabled={c.parts.length >= 8} onClick={() => s.patch(c.id, (x) => ({ parts: [...x.parts, { x: 0.5, y: 0.5, z: 2.2 }], dur: Math.max(x.dur, Math.min(maxDur(s.p, x), (x.parts.length + 3) * 1.6)) }))}>
            <Ic n="plus" s={14} />{' '}{tr('আরও জায়গা')}</button>
          <button type="button" className="btn sm" disabled={c.parts.length < 2} onClick={() => s.patch(c.id, (x) => ({ parts: x.parts.filter((_, j) => j !== Math.min(on, x.parts.length - 1)) }))}>
            <Ic n="trash" s={14} />{' '}{tr('বাছাই করাটি বাদ')}</button>
        </div>
      )}
    </div>
  )
}

