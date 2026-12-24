<p align="center">
  <img src="docs/media/cover.webp" width="100%" alt="Death Note — If the Death Note belonged to you, would you use it?">
</p>

<p align="center">
  <a href="https://github.com/Eureka9232/DEATH_NOTE/releases/tag/Death-Note_v1%28demo_sound%29"><b>Download V1</b></a> &nbsp; ◆ &nbsp;
  <a href="#the-story">The story</a> &nbsp; ◆ &nbsp;
  <a href="#run-locally">Run locally</a> &nbsp; ◆ &nbsp;
  <a href="#credits">Credits</a>
</p>

<p align="center">
  <img src="docs/media/apple.gif" width="220" alt="The red apple from the opening scene turning through 360 degrees">
</p>

<p align="center"><em>It starts with a name. Yours.</em></p>

## The story

**Death Note** is an interactive fan project told through a red apple, a black notebook and eight character cards. Each scroll takes a bite out of the apple. When the core falls into ink, the first chapter begins.

<p align="center">
  <img src="docs/media/question.webp" width="49%" alt="A red apple beside the question What is God?">
  <img src="docs/media/chapter.webp" width="49%" alt="Chapter I — The Death Note">
</p>

### I &nbsp; · &nbsp; The notebook

Open the cover and turn the pages one at a time. Between the rules of the Death Note, someone has left a card.

<p align="center">
  <img src="docs/media/rules.webp" width="49%" alt="The first two pages of rules in the open notebook">
  <img src="docs/media/archive.webp" width="49%" alt="Chapter II — The Archive and its closed cardholder">
</p>

### II &nbsp; · &nbsp; The archive

Open the case to meet Light, L, Ryuk, Misa, Rem, Near, Mello and Mikami. Close it to continue. Move the cursor from side to side to compare Light’s and L’s answers to four questions about justice.

![Light and L face each other across a page divided into ink and paper](docs/media/justice.webp)

### III &nbsp; · &nbsp; The verdict

The notebook lands at your feet. Click the cover to take it or click outside to walk away. Each choice has its own ending and score.

<details>
<summary>Reveal the choice and one final scene</summary>

<p align="center">
  <img src="docs/media/choice.webp" width="49%" alt="The notebook at the moment of choice">
  <img src="docs/media/roses.webp" width="49%" alt="The End — the notebook among blue roses">
</p>

At **The End**, click **Start Again** to break the glass and reveal the credits. Scroll to Mr Enstab and choose **View Models** to rotate six pieces designed for 3D printing.

</details>

## Sound & controls

**Veil** pairs cello with choir. The sound of turning paper follows each moving page. The score changes with your decision and gives way to an electronic theme in the credits.

| Action | Control |
| --- | --- |
| Begin | Enter a three-part name such as `Aki No Yoru` and press **Enter**. A fictional name works. |
| Listen | Sound is on by default. If your browser pauses it, click the name field or start typing. Click **Sound on** to mute or hover to adjust the volume. |
| Navigate | Scroll, swipe or use **↑** and **↓**. Move to the right edge to reveal chapter markers. |
| Resume | Reload in the same tab. The browser keeps your name and position in session storage. |

## Run locally

Use Node.js 20.9 or newer and Bun 1.3.13. A desktop browser with WebGL 2 and headphones gives you the full experience.

```sh
git clone https://github.com/Eureka9232/DEATH_NOTE.git
cd DEATH_NOTE
bun install --frozen-lockfile
bun run dev
```

Open [localhost:3000](http://localhost:3000). For a production build, run `bun run build` followed by `bun run start`.

The site uses **Next.js**, **React**, **TypeScript**, **Three.js** and the **Web Audio API**. The [3D models](public/3d), [sound files](public/audio) and [story code](app) are included in this repository.

## Credits

**[Eureka](https://github.com/Eureka9232)** · Lead developer<br>
**Mr Enstab** · 3D printing support

<sub>Unofficial fan project inspired by Death Note, created by Tsugumi Ohba and Takeshi Obata. The original work and characters belong to their respective rights holders.</sub>
