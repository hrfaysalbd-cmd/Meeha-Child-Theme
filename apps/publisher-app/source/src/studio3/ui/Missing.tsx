/** r66 — files the project uses that are no longer in the folder, and the ways to bring them back. */
import type { MediaItem } from '../model'
import { useStudio, type Studio } from '../store'
import { bn, fileSize, Ic, Modal } from './bits'
import { RelinkButton } from './Library'

export function LostList({ s, lost }: { s: Studio; lost: MediaItem[] }) {
  const clips = useStudio(s, (x) => x.project.clips)
  return (
    <>
      <ul className="lost-list" data-testid="lost-list">
        {lost.map((m) => (
          <li key={m.id}>
            <Ic n={m.kind === 'audio' ? 'music' : 'media'} s={20} />
            <div>
              <b title={m.name}>{m.name}</b>
              <small>
                {fileSize(m.size)}, টাইমলাইনে {bn(clips.filter((c) => c.media === m.id).length)} জায়গায়
              </small>
            </div>
            {m.origin && (
              <button type="button" className="btn sm" title="প্রতিনিধির পাঠানো ফাইলটি সাইট থেকে আবার নামাবে" onClick={() => void s.fetchAgain(m, m.origin!.attachmentId, m.origin!.hd)}>
                <Ic n="download" s={14} /> আবার নামান
              </button>
            )}
            <RelinkButton s={s} m={m} />
          </li>
        ))}
      </ul>
      <button type="button" className="btn" onClick={() => void s.findLost().then((n) => s.notify({ text: n ? `${bn(n)}টি ফাইল পাওয়া গেছে।` : 'বেছে নেওয়া ফোল্ডারে ফাইলগুলো নেই। “ফাইল দেখিয়ে দিন” চাপুন।' }))}>
        <Ic n="search" s={16} /> ফোল্ডারে আবার খুঁজুন
      </button>
    </>
  )
}

export function MissingDialog({ s, lost, onClose }: { s: Studio; lost: MediaItem[]; onClose: () => void }) {
  return (
    <Modal title="হারানো ফাইল" onClose={onClose}>
      <p className="hint">ফাইল মুছে গেলে, নাম বদলালে বা অন্য ফোল্ডারে সরালে এমন হয়। আপনার কাটা-জোড়া ঠিক আছে, শুধু ফাইলগুলো দেখিয়ে দিন।</p>
      <LostList s={s} lost={lost} />
    </Modal>
  )
}
