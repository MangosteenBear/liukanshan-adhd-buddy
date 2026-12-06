import computerGif from "../../../assets/liukanshan/computer.gif";
import computerPng from "../../../assets/liukanshan/computer.png";
import dribbleGif from "../../../assets/liukanshan/dribble.gif";
import dribblePng from "../../../assets/liukanshan/dribble.png";
import dozeGif from "../../../assets/liukanshan/doze.gif";
import dozePng from "../../../assets/liukanshan/doze.png";
import idleGif from "../../../assets/liukanshan/idle.gif";
import idlePng from "../../../assets/liukanshan/idle.png";
import swayGif from "../../../assets/liukanshan/sway.gif";
import swayPng from "../../../assets/liukanshan/sway.png";
import waveGif from "../../../assets/liukanshan/wave.gif";
import wavePng from "../../../assets/liukanshan/wave.png";
import { clipFor, type ClipName } from "../../shared/appearance";
import type { Pose } from "../../shared/types";

const motion: Record<ClipName, string> = {
  idle: idleGif,
  wave: waveGif,
  sway: swayGif,
  computer: computerGif,
  doze: dozeGif,
  dribble: dribbleGif,
};

const posters: Record<ClipName, string> = {
  idle: idlePng,
  wave: wavePng,
  sway: swayPng,
  computer: computerPng,
  doze: dozePng,
  dribble: dribblePng,
};

export function Buddy({ pose, resting, still }: { pose: Pose; resting: boolean; still: boolean }) {
  const clip = clipFor(pose, resting);
  return (
    <div className={`buddy${still ? " buddy-still" : ""}`} aria-hidden="true">
      <img className="buddy-image" src={still ? posters[clip] : motion[clip]} alt="" draggable={false} />
    </div>
  );
}
