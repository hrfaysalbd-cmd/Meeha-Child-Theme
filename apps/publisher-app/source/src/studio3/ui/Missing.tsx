/** r66 — files the project uses that are no longer in the folder, and the ways to bring them back. */
import type { MediaItem } from '../model'
import { useStudio, type Studio } from '../store'
import { bn, fileSize, Ic, Modal } from './bits'
import { RelinkButton } from './Library'
import { tr } from '../i18n'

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
              <small>{tr('{0}, টাইমলাইনে {1} জায়গায়', fileSize(m.size), bn(clips.filter((c) => c.media === m.id).length))}</small>
            </div>
            {m.origin && (
              <button type="button" className="btn sm" title={tr('প্রতিনিধির পাঠানো ফাইলটি সাইট থেকে আবার নামাবে')} onClick={() => void s.fetchAgain(m, m.origin!.attachmentId, m.origin!.hd)}>
                <Ic n="download" s={14} />{' '}{tr('আবার নামান')}</button>
            )}
            {m.lib && (
              <button type="button" className="btn sm" title={tr('ফাইলটি পাবলিশারের গ্যালারি থেকে আবার আনবে')} onClick={() => void s.fromGallery({ id: m.lib!, name: m.name })}>
                <Ic n="download" s={14} />{' '}{tr('গ্যালারি থেকে আনুন')}</button>
            )}
            <RelinkButton s={s} m={m} />
          </li>
        ))}
      </ul>
      <button type="button" className="btn" onClick={() => void s.findLost().then((n) => s.notify({ text: n ? tr('{0}টি ফাইল পাওয়া গেছে।', bn(n)) : tr('বেছে নেওয়া ফোল্ডারে ফাইলগুলো নেই। “ফাইল দেখিয়ে দিন” চাপুন।') }))}>
        <Ic n="search" s={16} />{' '}{tr('ফোল্ডারে আবার খুঁজুন')}</button>
    </>
  )
}

export function MissingDialog({ s, lost, onClose }: { s: Studio; lost: MediaItem[]; onClose: () => void }) {
  return (
    <Modal title={tr('হারানো ফাইল')} onClose={onClose}>
      <p className="hint">{tr('ফাইল মুছে গেলে, নাম বদলালে বা অন্য ফোল্ডারে সরালে এমন হয়। আপনার কাটা-জোড়া ঠিক আছে, শুধু ফাইলগুলো দেখিয়ে দিন।')}</p>
      <LostList s={s} lost={lost} />
    </Modal>
  )
}
