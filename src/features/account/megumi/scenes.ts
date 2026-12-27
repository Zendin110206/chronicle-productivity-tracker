/** The clips in public/megumi. Each one is a scene from the anime Saekano. */
export type Clip = "rest" | "hide" | "empty" | "welcome" | "hill" | "smile" | "cafe";

export type Scene = {
  clip: Clip;
  japanese: string;
  english: string;
  /** The squares around her go out after a wrong password, and bloom for who comes in. */
  mood?: "wrong" | "bloom" | "doubt";
};

const offline: Scene = {
  clip: "cafe",
  japanese: "つながらないね。ここで待ってるから。",
  english: "No connection. I'll wait right here.",
};

/** Whoever comes back finds her on the sofa. */
export const SIGN_IN = {
  hello: { clip: "rest", japanese: "あ、来たんだ。", english: "Oh, you came." },
  password: {
    clip: "hide",
    japanese: "大丈夫、見てないから。",
    english: "It's fine, I'm not looking.",
  },
  visible: { clip: "rest", japanese: "……見えちゃった。", english: "...I saw that." },
  wrong: {
    clip: "empty",
    japanese: "なんだかなぁ。",
    english: "Good grief. That's not it.",
    mood: "wrong",
  },
  offline,
  done: {
    clip: "welcome",
    japanese: "おかえり。今日も頑張ろうね。",
    english: "Welcome back. Let's do our best today too.",
    mood: "bloom",
  },
} satisfies Record<string, Scene>;

/** Somebody new meets her on the hill with the cherry trees, where her own story begins too. */
export const SIGN_UP = {
  hello: {
    clip: "hill",
    japanese: "はじめまして、かな。",
    english: "So this is how we meet, I guess.",
  },
  password: {
    clip: "smile",
    japanese: "見てないよ。ほんとに。",
    english: "I'm not looking. Really.",
  },
  visible: { clip: "hill", japanese: "……見えちゃった。", english: "...I saw that." },
  wrong: {
    clip: "empty",
    japanese: "なんだかなぁ。",
    english: "Good grief. That didn't work.",
    mood: "wrong",
  },
  offline,
  done: {
    clip: "welcome",
    japanese: "これからよろしくね。",
    english: "Let's get along from now on.",
    mood: "bloom",
  },
} satisfies Record<string, Scene>;

/** Somebody who counts hours should know how late it is. */
export function greetingAt(hour: number): Scene {
  if (hour >= 4 && hour < 10) {
    return { clip: "rest", japanese: "おはよう。早いね。", english: "Good morning. You're early." };
  }
  if (hour >= 22 || hour < 4) {
    return { clip: "rest", japanese: "まだ起きてたんだ。", english: "Oh, you're still up." };
  }
  return SIGN_IN.hello;
}

export const rememberName = (name: string): Scene => ({
  clip: "hill",
  japanese: `${name}さん、だね。覚えたよ。`,
  english: `${name}, right? I'll remember that.`,
});

/** Her answer to the excuse below the form. */
export const DOUBT: Scene = {
  clip: "empty",
  japanese: "……そういうことにしておくね。",
  english: "...Sure. Let's go with that.",
  mood: "doubt",
};

export const CLOSED: Scene = {
  clip: "hill",
  japanese: "ごめんね、ここは身内だけなんだ。",
  english: "Sorry, this one is just for us.",
};

export const FORGOT: Scene = {
  clip: "rest",
  japanese: "忘れちゃった？よくあることだよ。",
  english: "You forgot it? It happens.",
};

export const SENT: Scene = {
  clip: "rest",
  japanese: "送ったよ。メール、見てみて。",
  english: "Sent. Have a look at your e-mail.",
};

export const EXPIRED: Scene = {
  clip: "cafe",
  japanese: "遅かったね。もう切れちゃってるよ。",
  english: "You're late. It has already expired.",
};

export const NEW_PASSWORD: Scene = {
  clip: "hide",
  japanese: "今度は忘れないでね。",
  english: "Don't forget it this time, okay?",
};

/** All clips that a page can show, so that they are ready before they are needed. */
export const clipsOf = (scenes: Record<string, Scene>): Clip[] => [
  ...new Set(Object.values(scenes).map((scene) => scene.clip)),
];
