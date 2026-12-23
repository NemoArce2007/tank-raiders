<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no">
<meta name="theme-color" content="#08224d">
<title>坦克奇兵 · 3V3 好友联机与人机训练</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect width='24' height='24' rx='5' fill='%231272f2'/%3E%3Cpath fill='gold' d='M12 2l3 7 7 .5-5.5 5 1 7L12 18 6 21.5 7 14 2 9.5 9 9Z'/%3E%3C/svg%3E">
<style>@@CSS@@
</style>
</head>
<body>
<svg aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden" xmlns="http://www.w3.org/2000/svg">
<defs>
<symbol id="speaker" viewBox="0 0 24 24"><path d="M2 8h4l6-5v18l-6-5H2Z"/><path d="M15 7q5 5 0 10m3-14q9 9 0 18" fill="none" stroke="currentColor" stroke-width="2.5"/></symbol>
<symbol id="mute" viewBox="0 0 24 24"><path d="M2 8h4l6-5v18l-6-5H2Z"/><path d="m15 8 7 8m0-8-7 8" stroke="currentColor" stroke-width="2.5"/></symbol>
<symbol id="full" viewBox="0 0 24 24"><path d="M2 2h8v3H5v5H2ZM14 2h8v8h-3V5h-5ZM2 14h3v5h5v3H2ZM14 19h5v-5h3v8h-8Z"/></symbol>
<symbol id="help" viewBox="0 0 24 24"><path d="M4 7V5h2V3h2V2h8v1h2v2h2v6h-2v2h-3v2h-1v2h-4v-4h2v-2h3V9h1V7h-2V6h-4v1H8v2H4ZM10 19h4v4h-4z"/></symbol>
<symbol id="medal" viewBox="0 0 24 24"><path d="M1 3h22v7h-2v2h-3v2H6v-2H3v-2H1Z" fill="#ff9e16"/><path d="M3 5h18v4h-2v1H5V9H3Z" fill="#163568"/><path d="M6 2h12v10h-2v2h-2v4h4v2h2v2H4v-2h2v-2h4v-4H8v-2H6Z" fill="#ffd12d"/><path d="M8 3h3v8H8ZM6 19h10v1H6Z" fill="#fff8aa"/><path d="M16 4h2v8h-2v2h-2v3h-2v-4h2v-2h2ZM4 21h16v1H4Z" fill="#f08322"/></symbol>
<symbol id="crew" viewBox="0 0 24 24"><path d="M6 3h5v2h2v5h-2v2H6v-2H4V5h2ZM4 13h9v2h2v2h2v5H0v-5h2v-2h2ZM15 5h4v1h2v5h-2v1h-4ZM16 14h5v2h2v2h1v4h-5v-6h-3Z"/></symbol>
<symbol id="go" viewBox="0 0 24 24"><path d="M4 2h3v2h4v2h3v2h3v2h4v4h-4v2h-3v2h-3v2H7v2H4Z"/></symbol>
<symbol id="map" viewBox="0 0 24 24"><path d="m1 6 7-4v16l-7 4ZM9 2l6 4v16l-6-4ZM16 6l7-4v16l-7 4Z" fill="#fff1bd"/><path d="m9 2 6 4v16l-6-4Z" fill="#ffb93b"/><path d="M16 6h5v5h-5zM2 14h5v4H2z" fill="#75d95f"/><path d="m4 11 3 1 2-1 4 3 5-2" fill="none" stroke="#dc5639" stroke-width="2" stroke-dasharray="2 1"/></symbol>
<symbol id="next" viewBox="0 0 24 24"><path d="M6 2h5v3h3v3h3v3h3v3h-3v3h-3v3h-3v2H6v-4h3v-3h3v-3H9V9H6z"/></symbol>
<symbol id="close" viewBox="0 0 24 24"><path d="M4 4 20 20M4 20 20 4" stroke="currentColor" stroke-width="4"/></symbol>
<symbol id="stop" viewBox="0 0 24 24"><path d="M4 3h6v18H4zM14 3h6v18h-6z"/></symbol>
<symbol id="shot" viewBox="0 0 24 24"><g transform="rotate(42 12 12)"><path d="M7 17V8h1V5h2V3h1V2h2v1h1v2h2v3h1v9zM6 19h12v3H6z"/></g></symbol>
<symbol id="bolt" viewBox="0 0 24 24"><path d="M13 1H20L13 10h8L6 24l4-11H3Z"/></symbol>
<symbol id="star" viewBox="0 0 24 24"><path stroke="#192b50" stroke-width="1.8" d="m12 1 3 7 8 1-6 6 1 7-6-3.5L5 22l2-7-6-6 8-1Z"/></symbol>
</defs></svg>
<main id="lobby">
  <div id="scenery"></div><div id="leaves"></div>
  <div class="topline">
    <div class="group fleet">
      <button id="garage" class="blue compact" aria-label="扩展玩法" title="扩展玩法 · 选车与升级"><span id="miniTank"></span><span>扩展玩法</span><svg><use href="#next"/></svg></button>
      <button id="record" class="blue compact" aria-label="我的战绩"><svg><use href="#medal"/></svg><span>战绩</span></button>
    </div>
    <div class="group">
      <button class="icon blue audio" aria-label="音效" title="音效 M"><svg><use href="#speaker"/></svg></button>
      <button class="icon blue" id="guide" title="玩法说明" aria-label="玩法说明"><svg><use href="#help"/></svg></button>
      <button class="icon blue full" title="全屏 F" aria-label="全屏"><svg><use href="#full"/></svg></button>
    </div>
  </div>
  <section class="hero">
    <h1 aria-label="坦克奇兵 3V3 海岛攻防">@@LOGO@@</h1>
    <div class="cta">
      <div class="launch">
      <button id="start" class="yellow"><svg><use href="#go"/></svg><span>人机训练<small>2018　·　120 秒</small></span></button>
      <button id="friends" class="blue"><svg><use href="#crew"/></svg><span>好友联机<small>3V3　·　邀请入队</small></span></button>
      </div>
      <button id="choose" class="blue"><svg><use href="#map"/></svg><span id="current"></span><svg><use href="#next"/></svg></button>
      <div class="switcher" id="trainingDifficulty" role="group" aria-label="人机难度"></div>
    </div>
  </section>
</main>
<section id="arena" hidden>
  <canvas id="screen" aria-label="俯视战场，蓝方从下方向上进攻"></canvas>
  <div id="playbar" class="group">
    <button class="blue icon" id="pause" title="暂停 Esc" aria-label="暂停"><svg><use href="#stop"/></svg></button>
    <button class="blue icon audio" title="音效 M" aria-label="音效"><svg><use href="#speaker"/></svg></button>
  </div>
  <div id="stick"><div id="knob"></div></div>
  <button id="fire" class="round" aria-label="开火"><svg><use href="#shot"/></svg><kbd>J</kbd></button>
  <button id="jump" class="round" aria-label="雷霆突击" hidden><svg><use href="#bolt"/></svg><kbd>K</kbd></button>
  <div id="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动　<kbd>J</kbd> 点射</div>
  <div id="live" role="status" aria-live="off"></div>
</section>
<div id="overlay" hidden>
 <section id="panel" role="dialog" aria-modal="true" aria-labelledby="heading">
  <header><h2 id="heading"></h2><button id="back" type="button" class="red icon" aria-label="关闭"><svg aria-hidden="true"><use href="#close"/></svg></button></header>
  <div id="content"></div><footer id="actions"></footer>
 </section>
</div>
<div id="toast" hidden></div>
<script>@@BATTLE@@
@@ART@@
@@TERRAIN@@
@@DRAW@@
@@APP@@
@@ONLINE@@
</script>
</body></html>
