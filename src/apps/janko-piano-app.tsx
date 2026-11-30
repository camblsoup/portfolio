import { SplendidGrandPiano } from "smplr";
import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { createStore } from "solid-js/store";
import { AppComponentProps } from "../kernel/app-registry/structure";

interface PianoKey
{
  code: string;
  label: string;
  note: string;
  isSharp?: boolean;
}

const KEYBOARD_ROWS: PianoKey[][] = [
  // === UPPER MANUAL (Octaves 4–5) ===
  // Row 0: Number row (C# whole-tone scale)
  [
    { code: "Digit1", label: "1", note: "B3" },
    { code: "Digit2", label: "2", note: "C#4", isSharp: true },
    { code: "Digit3", label: "3", note: "D#4", isSharp: true },
    { code: "Digit4", label: "4", note: "F4" },
    { code: "Digit5", label: "5", note: "G4" },
    { code: "Digit6", label: "6", note: "A4" },
    { code: "Digit7", label: "7", note: "B4" },
    { code: "Digit8", label: "8", note: "C#5", isSharp: true },
    { code: "Digit9", label: "9", note: "D#5", isSharp: true },
    { code: "Digit0", label: "0", note: "F5" },
    { code: "Minus", label: "-", note: "G5" },
    { code: "Equal", label: "=", note: "A5" },
  ],

  // Row 1: Top letter row (C whole-tone scale)
  [
    { code: "KeyQ", label: "Q", note: "C4" },
    { code: "KeyW", label: "W", note: "D4" },
    { code: "KeyE", label: "E", note: "E4" },
    { code: "KeyR", label: "R", note: "F#4", isSharp: true },
    { code: "KeyT", label: "T", note: "G#4", isSharp: true },
    { code: "KeyY", label: "Y", note: "A#4", isSharp: true },
    { code: "KeyU", label: "U", note: "C5" },
    { code: "KeyI", label: "I", note: "D5" },
    { code: "KeyO", label: "O", note: "E5" },
    { code: "KeyP", label: "P", note: "F#5", isSharp: true },
    { code: "BracketLeft", label: "[", note: "G#5", isSharp: true },
    { code: "BracketRight", label: "]", note: "A#5", isSharp: true },
  ],

  // === LOWER MANUAL (Octaves 3–4, one octave down) ===
  // Row 2: Home row (C# whole-tone scale, shifted right to match QWERTY stagger)
  [
    { code: "KeyA", label: "A", note: "C#3", isSharp: true },
    { code: "KeyS", label: "S", note: "D#3", isSharp: true },
    { code: "KeyD", label: "D", note: "F3" },
    { code: "KeyF", label: "F", note: "G3" },
    { code: "KeyG", label: "G", note: "A3" },
    { code: "KeyH", label: "H", note: "B3" },
    { code: "KeyJ", label: "J", note: "C#4", isSharp: true },
    { code: "KeyK", label: "K", note: "D#4", isSharp: true },
    { code: "KeyL", label: "L", note: "F4" },
    { code: "Semicolon", label: ";", note: "G4" },
    { code: "Quote", label: "'", note: "A4" },
  ],

  // Row 3: Bottom row (C whole-tone scale, shifted right)
  [
    { code: "KeyZ", label: "Z", note: "D3" },
    { code: "KeyX", label: "X", note: "E3" },
    { code: "KeyC", label: "C", note: "F#3", isSharp: true },
    { code: "KeyV", label: "V", note: "G#3", isSharp: true },
    { code: "KeyB", label: "B", note: "A#3", isSharp: true },
    { code: "KeyN", label: "N", note: "C4" },
    { code: "KeyM", label: "M", note: "D4" },
    { code: "Comma", label: ",", note: "E4" },
    { code: "Period", label: ".", note: "F#4", isSharp: true },
    { code: "Slash", label: "/", note: "G#4", isSharp: true },
  ],

  // Row 4: Modifier row (Currently just sustain)
  [
    { code: "Space", label: "Sustain - Space Bar", note: "Sustain" },
  ],
];

export const NOTE_MAP: Record<string, string> = {
  ...Object.fromEntries(KEYBOARD_ROWS.flat().map((k) => [k.code, k.note])),
};

export function JankoPianoApp({ bridge }: AppComponentProps)
{
  const [activeNotes, setActiveNotes] = createStore<Record<string, boolean>>({});
  const [isLoaded, setIsLoaded] = createSignal(false);

  let audioContext: AudioContext | null;
  let piano: SplendidGrandPiano | null;

  let isSustaining = false;
  const sustainStopIds = new Set<string>();
  const pointerNotes = new Map<number, { code: string; stopId: string }>();
  const [pointerActiveNotes, setPointerActiveNotes] = createStore<Record<string, number>>({});

  const ensureAudio = () =>
  {
    if (!audioContext)
    {
      audioContext = new AudioContext();
      piano = new SplendidGrandPiano(audioContext);
      piano.load.then(() => setIsLoaded(true));
    }
    if (audioContext.state === "suspended")
    {
      audioContext.resume();
    }
  };

  const releasePointerNote = (pointerId: number) =>
  {
    const current = pointerNotes.get(pointerId);
    if (!current)
    {
      return;
    }

    pointerNotes.delete(pointerId);
    const activeCount = pointerActiveNotes[current.code] ?? 0;
    setPointerActiveNotes(current.code, Math.max(0, activeCount - 1));

    if (isSustaining)
    {
      sustainStopIds.add(current.stopId);
    }
    else
    {
      piano?.stop(current.stopId);
    }
  };

  const startPointerNote = (key: PianoKey, pointerId: number) =>
  {
    if (key.note === "Sustain")
    {
      releasePointerNote(pointerId);
      return;
    }

    const current = pointerNotes.get(pointerId);
    if (current?.code === key.code)
    {
      return;
    }
    releasePointerNote(pointerId);

    ensureAudio();
    const stopId = `pointer-${pointerId}-${key.code}`;
    if (sustainStopIds.has(stopId))
    {
      piano?.stop(stopId);
      sustainStopIds.delete(stopId);
    }

    pointerNotes.set(pointerId, { code: key.code, stopId });
    setPointerActiveNotes(key.code, (pointerActiveNotes[key.code] ?? 0) + 1);
    piano?.start({ note: key.note, stopId });
  };

  const handlePointerDown = (event: PointerEvent, key: PianoKey) =>
  {
    if (event.button !== 0 || key.note === "Sustain" || !isLoaded())
    {
      return;
    }

    event.preventDefault();
    startPointerNote(key, event.pointerId);
  };

  const handleKeyDown = (event: KeyboardEvent) =>
  {
    if (event.repeat)
    {
      return;
    }

    const note = NOTE_MAP[event.code];
    if (!note)
    {
      return;
    }

    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
    {
      return;
    }

    event.preventDefault();
    if (!isLoaded())
    {
      return;
    }
    ensureAudio();

    if (note === "Sustain")
    {
      isSustaining = true;
      piano?.setCC(64, 127);
      setActiveNotes(event.code, true);
      return;
    }

    if (sustainStopIds.has(event.code))
    {
      piano?.stop(event.code);
      sustainStopIds.delete(event.code);
    }

    setActiveNotes(event.code, true);
    piano?.start({ note, stopId: event.code });
  };

  const handleKeyUp = (event: KeyboardEvent) =>
  {
    const note = NOTE_MAP[event.code];
    if (!note || !isLoaded())
    {
      return;
    }

    if (note === "Sustain")
    {
      isSustaining = false;
      piano?.setCC(64, 0);
      setActiveNotes(event.code, false);

      sustainStopIds.forEach((stopId) => piano?.stop(stopId));
      sustainStopIds.clear();
      return;
    }

    setActiveNotes(event.code, false);

    if (isSustaining)
    {
      sustainStopIds.add(event.code);
    }
    else
    {
      piano?.stop(event.code);
    }
  };

  onMount(() =>
  {
    ensureAudio();
    const handlePointerUp = (event: PointerEvent) => releasePointerNote(event.pointerId);
    const releaseAllPointerNotes = () =>
    {
      [...pointerNotes.keys()].forEach(releasePointerNote);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("blur", releaseAllPointerNotes);

    onCleanup(() =>
    {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("blur", releaseAllPointerNotes);
      releaseAllPointerNotes();
      piano?.stop();
      audioContext?.close();
    });
  });

  return (
    <Show
      when={isLoaded()}
      fallback={
        <div class="janko-loading" role="status">
          Loading piano…
        </div>
      }
    >
      <div
        class="janko-keyboard"
        aria-busy={!isLoaded()}
        style={{
          "--keys-per-row": KEYBOARD_ROWS[0]?.length || 12,
          "--total-rows": KEYBOARD_ROWS.length,
        }}
      >
        <For each={KEYBOARD_ROWS}>
          {(row, rowIndex) => (
            <div
              class="janko-row"
              style={{ "--row-index": rowIndex() }}
            >
              <For each={row}>
                {(key) => (
                  <div
                    class="janko-key"
                    classList={{
                      active: activeNotes[key.code] || (pointerActiveNotes[key.code] ?? 0) > 0,
                      sharp: key.isSharp,
                    }}
                    onPointerDown={(event) => handlePointerDown(event, key)}
                    onPointerEnter={(event) =>
                    {
                      if (pointerNotes.has(event.pointerId))
                      {
                        startPointerNote(key, event.pointerId);
                      }
                    }}
                  >
                    <Show
                      when={key.note !== "Sustain"
                        && (activeNotes[key.code] || (pointerActiveNotes[key.code] ?? 0) > 0)}
                    >
                      <span class="note-name">{key.note}</span>
                    </Show>
                    <span class="key-label">{key.label}</span>
                  </div>
                )}
              </For>
            </div>
          )}
        </For>
      </div>
    </Show>
  );
}
