/**
 * The Inbox's side of a question's things to look at (ui blocks/QuestionLooks.tsx): in a thread a row opens its file
 * over the whole window and the open one is marked; in Decision mode a row opens the viewer beside the question inside
 * the dialog (decisions/DecisionLook.tsx), which steps through the list and closes, while a file the question does not
 * list still opens as before (the dialog tucks away and the file opens beside the thread). The viewer's keys, focus and
 * what it shows for each kind of thing: questionLooksViewer.test.tsx.
 *
 * What regresses if this fails: a tap opens nothing, opens the wrong file, tucks the dialog away for a listed thing,
 * steps out of the list, loses its close, or a file outside the list stops opening as it did.
 *
 * DOM-gated (DOM_TESTS=1, happy-dom), from tests/dom-test-list.txt. Fixtures: questionLooks.fixtures.tsx.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { act } from 'react';
import { resetImageSrcResolver, setImageSrcResolver } from '@plannotator/ui/components/ImageThumbnail';
import { inboxImageSrcResolver } from './images';
import type { InboxMessageWire } from '@plannotator/core/inbox-types';
import { BODY, cleanup, decision, hasDom, message, mount, rerender, ROOT, rows } from './questionLooks.fixtures';

const { DecisionCard } = (hasDom ? await import('./decisions/DecisionCard') : {}) as typeof import('./decisions/DecisionCard');
const { MessageBody } = (hasDom ? await import('./parts/MessageBody/MessageBody') : {}) as typeof import('./parts/MessageBody/MessageBody');

let imageServer: ReturnType<typeof Bun.serve> | null = null;
let savedUrl = '';
let savedMatchMedia: typeof window.matchMedia | undefined;
afterEach(() => {
  cleanup();
  resetImageSrcResolver();
  if (savedUrl) (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM.setURL(savedUrl);
  savedUrl = '';
  imageServer?.stop(true);
  imageServer = null;
  if (savedMatchMedia) window.matchMedia = savedMatchMedia;
  savedMatchMedia = undefined;
});

/** A thing's row under "Based on" by its name; pictures and recordings are drawn above the choices (QuestionSeen). */
const row = (el: HTMLElement, name: string) => rows(el).find((r) => r.textContent!.startsWith(name))!;

describe.skipIf(!hasDom)('things to look at in a thread', () => {
  async function openMiddleShowsPicture() {
    const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='), (c) => c.charCodeAt(0));
    imageServer = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response(GIF, { headers: { 'Content-Type': 'image/gif' } }) });
    savedUrl = window.location.href;
    (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM.setURL(`http://127.0.0.1:${imageServer.port}/`);
    setImageSrcResolver(inboxImageSrcResolver);
    const body = [
      '![Outside](shots/shared.png)',
      '', ':::question', 'Which layout?', '',
      'Shows: ![First](shots/shared.png)',
      'Shows: ![Second](shots/shared.png)',
      'Shows: ![Third](shots/third.png)',
      'Shows: ![Recording](shots/clip.mp4)',
      '', '- [ ] A', '- [ ] B', ':::',
      '', ':::question', 'Another question?', '',
      'Shows: ![Other card](shots/other.png)',
      '', '- [ ] A', '- [ ] B', ':::',
    ].join('\n');
    const pictures = ['shared.png', 'third.png', 'other.png', 'clip.mp4'].map((name, i) =>
      ({ id: `att_pic${i}`, ref: `shots/${name}`, name, kind: name.endsWith('.mp4') ? 'video' : 'image', size: 100 }));
    const opened: string[] = [];
    const el = mount(
      <MessageBody message={{ ...message, body, inline_images: pictures } as unknown as InboxMessageWire}
        projectRoot={ROOT} onOpenAttachment={() => {}} onOpenInlineImage={(image) => opened.push(image.id)}
        readOnly={false} answers={new Map()} onPick={() => {}} footerFor={() => null} />,
    );
    const card = el.querySelector<HTMLElement>('[data-question-key]')!;
    const captions = [...card.querySelectorAll<HTMLButtonElement>('[data-question-seen-pick]')];
    expect(captions.map((c) => c.textContent)).toEqual(['First', 'Second', 'Third', 'Recording']);
    const settle = async (image: HTMLImageElement) => {
      await act(async () => { image.dispatchEvent(new Event('load')); await new Promise((done) => setTimeout(done, 0)); });
    };
    await settle(card.querySelector<HTMLImageElement>('[data-question-seen-frame] img')!);
    await act(async () => captions[1]!.click());
    const middle = card.querySelector<HTMLButtonElement>('[data-question-seen-open][data-question-look-at="1"]')!;
    await settle(middle.querySelector('img')!);
    middle.focus();
    // Click the picture itself, not just the enclosing button.
    await act(async () => middle.querySelector('img')!.click());
    return { middle, opened };
  }

  test('a Shows picture opens the card gallery at its exact occurrence, excluding the body and other cards', async () => {
    const { middle, opened } = await openMiddleShowsPicture();
    const viewer = () => document.querySelector<HTMLElement>('[data-image-lightbox]');
    const name = () => viewer()?.getAttribute('aria-label');
    const key = (key: string) => act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
    expect(name()).toBe('Second, image 2 of 3');
    await key('ArrowLeft');
    expect(name()).toBe('First, image 1 of 3');
    await key('ArrowRight');
    expect(name()).toBe('Second, image 2 of 3');
    await key('ArrowRight');
    expect(name()).toBe('Third, image 3 of 3');
    await key('ArrowRight');
    expect(name()).toBe('Third, image 3 of 3');
    await key('Escape');
    expect(viewer()).toBeNull();
    expect(opened).toEqual([]);
    await act(async () => middle.querySelector('img')!.click());
    expect(name()).toBe('Second, image 2 of 3');
    await key('ArrowRight');
    await act(async () => viewer()!.querySelector<HTMLButtonElement>('[data-lightbox-open-viewer]')!.click());
    expect(viewer()).toBeNull();
    expect(opened).toEqual(['att_pic1']);
  });

  test('a phone opens the captured Shows picture directly in the file viewer', async () => {
    savedMatchMedia = window.matchMedia;
    window.matchMedia = (query: string) => query === '(max-width: 767px)'
      ? { ...savedMatchMedia!.call(window, query), matches: true, addEventListener() {}, removeEventListener() {} } as MediaQueryList
      : savedMatchMedia!.call(window, query);
    const { opened } = await openMiddleShowsPicture();
    expect(document.querySelector('[data-image-lightbox]')).toBeNull();
    expect(opened).toEqual(['att_pic0']);
  });

  test('a tap opens that file over the whole window, and the open file is the marked row', () => {
    const opened: string[] = [];
    const draw = (openFile: string | null) => (
      <MessageBody message={message} projectRoot={ROOT} onOpenAttachment={(a, _start, view) => opened.push(`${a.id}:${view ?? 'as chosen'}`)} readOnly={false} answers={new Map()} onPick={() => {}} footerFor={() => null} openFile={openFile} />
    );
    const el = mount(draw(null));
    act(() => row(el, 'upload-errors.log').click());
    act(() => row(el, 'Failed upload').click());
    expect(opened).toEqual(['att_log:full', 'att_png:full']);
    expect(el.querySelector('[data-question-looks] [aria-current]')).toBeNull();
    rerender(draw('att_log'));
    expect(row(el, 'upload-errors.log').getAttribute('aria-current')).toBe('true');
    expect(row(el, 'PR #418').getAttribute('aria-current')).toBeNull();
  });

  test('a recording written as a picture plays in place above the choices, never the picture lightbox', () => {
    const body = BODY.replace('Shows: [Screen recording](shots/hotel-wifi.mp4)', 'Shows: ![clip](shots/clip.mp4)');
    const clip = { id: 'img_clip', ref: 'shots/clip.mp4', name: 'clip.mp4', kind: 'video', size: 100 };
    const opened: string[] = [];
    const el = mount(
      <MessageBody message={{ ...message, body, inline_images: [clip] } as unknown as InboxMessageWire} projectRoot={ROOT} onOpenAttachment={() => {}} onOpenInlineImage={(image) => opened.push(image.id)} onOpenUncapturedImage={() => opened.push('lightbox')} readOnly={false} answers={new Map()} onPick={() => {}} footerFor={() => null} />,
    );
    const video = el.querySelector<HTMLVideoElement>('[data-question-seen-frame] video')!;
    expect(video).not.toBeNull();
    act(() => video.click());
    expect(opened).toEqual([]);
  });

  test('a recording starts at the moment its reason names ("at 0:42")', () => {
    const body = BODY.replace('Shows: [Screen recording](shots/hotel-wifi.mp4)', 'Shows: ![clip](shots/clip.mp4)');
    const clip = { id: 'img_clip_at', ref: 'shots/clip.mp4', name: 'clip.mp4', kind: 'video', size: 100 };
    const el = mount(
      <MessageBody message={{ ...message, body, inline_images: [clip] } as unknown as InboxMessageWire} projectRoot={ROOT} onOpenAttachment={() => {}} onOpenInlineImage={() => {}} readOnly={false} answers={new Map()} onPick={() => {}} footerFor={() => null} />,
    );
    expect(el.querySelector('[data-question-seen-frame] video')!.getAttribute('src')).toEndWith('#t=42');
  });
});

describe.skipIf(!hasDom)('things to look at in Decision mode', () => {
  function card() {
    const tucked: (string | undefined)[] = [];
    const el = mount(
      <DecisionCard
        decision={decision}
        body={{ message, projectRoot: ROOT, repo: null, answers: new Map(), footerFor: () => null }}
        stamp={null}
        onPick={() => {}}
        onAction={() => {}}
        onOpenThread={(fileId) => tucked.push(fileId)}
        onOpenMessage={() => {}}
        onOpenFileRef={() => {}}
        onImage={() => {}}
        onPicture={() => {}}
        onOptionSet={() => {}}
        onTryPrototype={() => {}}
        fieldOpenRef={{ current: null }}
      />,
    );
    return { el, tucked };
  }
  const viewer = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-decision-look]');
  const count = (el: HTMLElement) => viewer(el)?.querySelector('[data-decision-look-count]')?.textContent;

  test('a tap opens the viewer beside the question in the dialog, with the choices still there; nothing tucks away', () => {
    const { el, tucked } = card();
    expect(viewer(el)).toBeNull();
    act(() => row(el, 'upload-errors.log').click());
    expect(viewer(el)).not.toBeNull();
    expect(viewer(el)!.getAttribute('aria-label')).toBe('upload-errors.log');
    // Counted among every thing the card shows, the pictures above the choices included.
    expect(count(el)).toBe('3 of 4');
    expect(row(el, 'upload-errors.log').getAttribute('aria-current')).toBe('true');
    expect(el.querySelectorAll('[data-question-option]').length).toBeGreaterThan(0);
    expect(tucked).toEqual([]);
  });

  test('next and previous step within the list, and stop at its ends', async () => {
    const { el } = card();
    await act(async () => row(el, 'upload-errors.log').click());
    const next = () => viewer(el)!.querySelector<HTMLButtonElement>('[data-decision-look-next]')!;
    const prev = () => viewer(el)!.querySelector<HTMLButtonElement>('[data-decision-look-prev]')!;
    expect(count(el)).toBe('3 of 4');
    // A log reads as text.
    expect(viewer(el)!.querySelector('pre')?.textContent).toContain('give-up');
    act(() => next().click());
    expect(count(el)).toBe('4 of 4');
    expect(next().disabled).toBe(true);
    // A pull request is its link, opening as links do.
    expect(viewer(el)!.querySelector('a')!.getAttribute('href')).toBe('https://github.com/acme/harbor/pull/418');
    act(() => prev().click());
    act(() => prev().click());
    // The recording, at the moment its reason names.
    expect(count(el)).toBe('2 of 4');
    expect(viewer(el)!.querySelector('video')).not.toBeNull();
    expect(viewer(el)!.querySelector('[data-look-at]')!.getAttribute('data-look-at')).toBe('42');
    act(() => prev().click());
    expect(count(el)).toBe('1 of 4');
    expect(prev().disabled).toBe(true);
  });

  test('close takes the viewer away and leaves the question as it was', () => {
    const { el } = card();
    act(() => row(el, 'upload-errors.log').click());
    act(() => viewer(el)!.querySelector<HTMLButtonElement>('[data-decision-look-close]')!.click());
    expect(viewer(el)).toBeNull();
    expect(el.querySelector('[data-question-looks] [aria-current]')).toBeNull();
  });

  test('a file the question does not list still opens as before: the dialog tucks away and it opens beside the thread', () => {
    const { el, tucked } = card();
    const link = [...el.querySelectorAll<HTMLAnchorElement>('a')].find((a) => a.textContent === 'the notes')!;
    act(() => link.click());
    expect(tucked).toEqual(['att_notes']);
    expect(viewer(el)).toBeNull();
  });
});
