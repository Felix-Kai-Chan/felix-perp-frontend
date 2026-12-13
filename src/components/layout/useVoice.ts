import { useCallback, useEffect, useRef, useState } from "react";

/** 语音识别的最小类型定义（TS 的 lib.dom 未内置 SpeechRecognition）。 */
type SpeechAlternativeLike = { transcript: string };
type SpeechResultLike = {
  isFinal: boolean;
  length: number;
  0: SpeechAlternativeLike;
};
type SpeechResultListLike = {
  length: number;
  [index: number]: SpeechResultLike;
};
type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: SpeechResultListLike;
};
type SpeechRecognitionErrorLike = { error: string };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
};
type RecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export type UseVoiceOptions = {
  /** 识别语言；缺省跟随浏览器 */
  lang?: string;
  /** 持续监听（默认 false，一次一句） */
  continuous?: boolean;
  /** 是否实时回调中间结果（默认 false） */
  interim?: boolean;
};

export type VoiceState = {
  /** 语音播报开关（默认关） */
  enabled: boolean;
  speaking: boolean;
  listening: boolean;
  /** 浏览器是否支持语音合成 */
  supported: boolean;
  error: string | null;
};

export function useVoice(opts: UseVoiceOptions = {}) {
  const [state, setState] = useState<VoiceState>({
    enabled: false,
    speaking: false,
    listening: false,
    supported: typeof window !== "undefined" && "speechSynthesis" in window,
    error: null,
  });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const lang = opts.lang ?? (typeof navigator !== "undefined" ? navigator.language : "en-US");

  /** 朗读文本（仅当播报开启） */
  const speak = useCallback(
    (text: string) => {
      if (!state.enabled || typeof window === "undefined" || !text) return;
      if (!("speechSynthesis" in window)) return;
      const clean = text.replace(/```[\s\S]*?```/g, "").replace(/\s+/g, " ").trim();
      if (!clean) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(clean);
        u.lang = lang;
        u.rate = 1.05;
        u.pitch = 1;
        u.onstart = () => setState((s) => ({ ...s, speaking: true }));
        u.onend = () => setState((s) => ({ ...s, speaking: false }));
        u.onerror = () => setState((s) => ({ ...s, speaking: false }));
        window.speechSynthesis.speak(u);
      } catch {
        setState((s) => ({ ...s, speaking: false }));
      }
    },
    [state.enabled, lang]
  );

  const stopSpeak = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setState((s) => ({ ...s, speaking: false }));
  }, []);

  /** 开始听写；final 结果通过回调返回 */
  const startListening = useCallback(
    (onResult: (transcript: string) => void) => {
      if (recognitionRef.current) return;
      const Ctor = getRecognitionCtor();
      if (!Ctor) {
        setState((s) => ({ ...s, error: "当前浏览器不支持语音识别" }));
        return;
      }
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = !!opts.continuous;
      rec.interimResults = !!opts.interim;
      rec.onstart = () => setState((s) => ({ ...s, listening: true, error: null }));
      rec.onend = () => {
        recognitionRef.current = null;
        setState((s) => ({ ...s, listening: false }));
      };
      rec.onresult = (event) => {
        let finalText = "";
        let interimText = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const alt = event.results[i][0];
          if (!alt) continue;
          if (event.results[i].isFinal) finalText += alt.transcript;
          else interimText += alt.transcript;
        }
        if (finalText) {
          onResult(finalText.trim());
          if (!opts.continuous) rec.stop();
        } else if (interimText && opts.interim) {
          onResult(interimText.trim());
        }
      };
      rec.onerror = (event) => {
        recognitionRef.current = null;
        setState((s) => ({ ...s, listening: false, error: event.error || "语音识别失败" }));
      };
      recognitionRef.current = rec;
      try {
        rec.start();
      } catch (err) {
        recognitionRef.current = null;
        setState((s) => ({
          ...s,
          listening: false,
          error: err instanceof Error ? err.message : "无法启动麦克风",
        }));
      }
    },
    [lang, opts.continuous, opts.interim]
  );

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    recognitionRef.current = null;
    setState((s) => ({ ...s, listening: false }));
  }, []);

  const toggleTTS = useCallback(() => {
    setState((s) => {
      const next = !s.enabled;
      if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return { ...s, enabled: next, speaking: next ? s.speaking : false };
    });
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return { state, speak, stopSpeak, startListening, stopListening, toggleTTS };
}
