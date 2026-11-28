// hud.js — everything drawn over the world: the HUD (score, gate progress,
// lives, dash charges, the farmer danger meter), the stage banner, and the
// four screens — title, pause, caught and escaped — with their real,
// mouse-clickable buttons. Button rectangles live here so main.js can hit
// -test the very same boxes the player sees.
(function (G) {
  "use strict";

  var Config = G.Config;
  var Art = G.Art;
  var C = Config.COLORS;
  var W = Config.DESIGN_W;
  var GY = Config.GROUND_Y;

  var BUTTONS = {
    play: { x: 740, y: 742, w: 440, h: 100 },
    restart: { x: 740, y: 848, w: 440, h: 92 },
    resume: { x: 740, y: 596, w: 440, h: 92 },
    mute: { x: 1830, y: 20, w: 68, h: 68 }
  };

  var HEAD_FONT = "'Trebuchet MS', Verdana, sans-serif";
  var BODY_FONT = "Verdana, Geneva, sans-serif";

  // ---- text helpers ---------------------------------------------------------

  function fmt(n) {
    return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60);
    var s = sec - m * 60;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
  }

  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || 700) + " " + size + "px " + HEAD_FONT;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(2, size / 8);
    ctx.strokeStyle = "rgba(24,20,16,0.85)";
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function plain(ctx, str, x, y, size, color, align) {
    ctx.font = "600 " + size + "px " + BODY_FONT;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = "rgba(22,28,34,0.78)";
    Art.rr(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,248,225,0.5)";
    ctx.lineWidth = 3;
    Art.rr(ctx, x, y, w, h, 18);
    ctx.stroke();
  }

  function drawButton(ctx, rect, label, primary) {
    var hover = G.Input.hover(rect);
    ctx.save();
    if (hover) {
      var cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
      ctx.translate(cx, cy);
      ctx.scale(1.035, 1.035);
      ctx.translate(-cx, -cy);
    }
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    Art.rr(ctx, rect.x, rect.y + 7, rect.w, rect.h, 20);
    ctx.fill();
    var grad = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
    if (primary) {
      grad.addColorStop(0, hover ? "#ff8a3d" : "#f4761f");
      grad.addColorStop(1, hover ? "#e85d04" : "#d95d0e");
    } else {
      grad.addColorStop(0, "#546e7a");
      grad.addColorStop(1, "#37474f");
    }
    ctx.fillStyle = grad;
    Art.rr(ctx, rect.x, rect.y, rect.w, rect.h, 20);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,248,225,0.85)";
    ctx.lineWidth = 3.5;
    Art.rr(ctx, rect.x, rect.y, rect.w, rect.h, 20);
    ctx.stroke();
    ctx.font = "900 " + Math.floor(rect.h * 0.42) + "px " + HEAD_FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff8e1";
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 2);
    ctx.restore();
  }

  function drawMuteButton(ctx) {
    var r = BUTTONS.mute;
    ctx.fillStyle = "rgba(22,28,34,0.6)";
    Art.rr(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.fill();
    var cx = r.x + 26, cy = r.y + r.h / 2;
    ctx.fillStyle = "#fff8e1";
    Art.poly(ctx, [cx - 12, cy - 6, cx - 4, cy - 6, cx + 6, cy - 15, cx + 6, cy + 15, cx - 4, cy + 6, cx - 12, cy + 6]);
    ctx.fill();
    if (G.Audio.isMuted()) {
      ctx.strokeStyle = "#ef5350";
      ctx.lineWidth = 5;
      Art.line(ctx, cx + 12, cy - 10, cx + 26, cy + 10);
      ctx.stroke();
      Art.line(ctx, cx + 26, cy - 10, cx + 12, cy + 10);
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#fff8e1";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx + 10, cy, 9, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 10, cy, 15, -0.9, 0.9);
      ctx.stroke();
    }
  }

  // ---- the HUD --------------------------------------------------------------

  function drawHUD(ctx, game) {
    // Score block, top-left, on the same dark backing pill as the other
    // clusters; the pill stretches only as its rows appear (combo, gobble).
    var comboShown = game.combo >= 2;
    ctx.fillStyle = "rgba(22,28,34,0.66)";
    Art.rr(ctx, 18, 16, 238, (comboShown ? 158 : 104) + 50, 14);
    ctx.fill();
    plain(ctx, "SCORE", 42, 44, 21, "rgba(255,248,225,0.85)");
    text(ctx, fmt(game.score), 40, 82, 47, "#ffffff");
    if (comboShown) {
      text(ctx, "COMBO x" + game.combo, 42, 132, 30, "#ffd94d");
      ctx.fillStyle = "rgba(255,217,77,0.35)";
      Art.rr(ctx, 42, 154, 190, 9, 4);
      ctx.fill();
      ctx.fillStyle = "#ffd94d";
      Art.rr(ctx, 42, 154, 190 * Math.max(0, game.comboTimer / Config.COMBO_WINDOW), 9, 4);
      ctx.fill();
    }

    // GOBBLE meter, under the combo bar: corn, pumpkins and golden
    // feathers fill it; a full meter burns down as a burst of speed.
    var gY = comboShown ? 190 : 136;
    var bursting = game.gobbleBurstT > 0;
    var flash = bursting && Math.floor(game.time * 6) % 2 === 0;
    // A tiny corn cob in front of the label says what fills the meter.
    ctx.save();
    ctx.translate(51, gY - 2);
    ctx.scale(0.4, 0.4);
    Art.drawCorn(ctx, 0, 0, game.time);
    ctx.restore();
    plain(ctx, bursting ? "GOBBLE BURST!" : "GOBBLE", 66, gY, 17, flash ? "#ffd94d" : "rgba(255,248,225,0.85)");
    ctx.fillStyle = "rgba(255,167,38,0.28)";
    Art.rr(ctx, 42, gY + 12, 190, 9, 4);
    ctx.fill();
    ctx.fillStyle = bursting ? (flash ? "#ff7043" : "#ffb74d") : "#ffa726";
    Art.rr(ctx, 42, gY + 12, 190 * Math.max(0, Math.min(1, (game.gobble || 0) / 100)), 9, 4);
    ctx.fill();

    // Gate progress, top-centre: a track, the run so far, and the stage name.
    var px = 660, pw = 600, py = 34;
    ctx.fillStyle = "rgba(22,28,34,0.55)";
    Art.rr(ctx, px - 14, py - 16, pw + 28, 66, 14);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    Art.rr(ctx, px, py, pw, 16, 8);
    ctx.fill();
    ctx.fillStyle = "#66bb6a";
    var fillW = pw * Math.min(1, game.distance / Config.COURSE_LENGTH);
    Art.rr(ctx, px, py, fillW, 16, 8);
    ctx.fill();
    // Stage boundary ticks, and a tiny turkey head riding the fill edge.
    ctx.fillStyle = "rgba(255,248,225,0.75)";
    for (var s = 0; s < Config.STAGES.length - 1; s++) {
      var tickX = px + pw * (Config.STAGES[s].until / Config.COURSE_LENGTH);
      ctx.fillRect(tickX - 1.5, py - 3, 3, 22);
    }
    if (game.state === "play") {
      ctx.fillStyle = "#7fb3d5";
      Art.circle(ctx, px + fillW, py + 8, 9);
      ctx.fill();
      ctx.fillStyle = "#f39c12";
      Art.poly(ctx, [px + fillW + 7, py + 5, px + fillW + 16, py + 8, px + fillW + 7, py + 11]);
      ctx.fill();
    }
    ctx.fillStyle = "#fff8e1";
    Art.poly(ctx, [px + pw + 2, py - 8, px + pw + 2, py + 22, px + pw + 20, py + 7]);
    ctx.fill();
    plain(ctx, Config.STAGES[game.stageIdx].name + "  ·  " + Math.floor(game.distance / Config.PX_PER_METER) + " m", px + pw / 2, py + 40, 20, "#fff8e1", "center");

    // Lives and dash charges, top-right (left of the mute button): one
    // dark backing pill, one row of hearts, one row of dash feathers.
    ctx.fillStyle = "rgba(22,28,34,0.66)";
    Art.rr(ctx, 1584, 14, 230, 122, 14);
    ctx.fill();
    for (var i = 0; i < Config.MAX_LIVES; i++) {
      Art.drawHeart(ctx, 1618 + i * 42, 50, 1.15, i < game.lives);
    }
    plain(ctx, "DASH", 1602, 102, 18, "rgba(255,248,225,0.9)");
    for (var d = 0; d < Config.MAX_DASH; d++) {
      ctx.save();
      ctx.globalAlpha = d < game.dashCharges ? 1 : 0.25;
      Art.drawFeatherBit(ctx, 1704 + d * 42, 106, -0.5, "#ffd94d", 1.05);
      ctx.restore();
    }
    if (game.shield) {
      Art.drawPumpkin(ctx, 1776, 158, game.time);
      plain(ctx, "SHIELD", 1744, 158, 18, "#ffb74d", "right");
    }

    // The farmer danger meter, bottom-left: how much room is left.
    var mx = 42, my = 1004, mw = 430;
    plain(ctx, "FARMER", mx, my - 20, 19, "rgba(255,248,225,0.9)");
    ctx.fillStyle = "rgba(22,28,34,0.55)";
    Art.rr(ctx, mx, my, mw, 22, 10);
    ctx.fill();
    var danger = 1 - (game.farmer.gap - Config.FARMER_CATCH_GAP) / (Config.FARMER_MAX_GAP - Config.FARMER_CATCH_GAP);
    danger = Math.max(0, Math.min(1, danger));
    ctx.fillStyle = danger > 0.72 ? "#ef5350" : danger > 0.45 ? "#ffb300" : "#66bb6a";
    if (danger > 0.72 && Math.floor(game.time * 6) % 2 === 0) ctx.fillStyle = "#ff8a80";
    Art.rr(ctx, mx + 3, my + 3, (mw - 6) * danger, 16, 8);
    ctx.fill();

    // A red pulse at the screen edge when he is nearly on top of the turkey.
    if (game.farmer.gap < 150 && game.state === "play") {
      var a = 0.16 + 0.12 * Math.sin(game.time * 9);
      var grad = ctx.createRadialGradient(W / 2, 540, 480, W / 2, 540, 1050);
      grad.addColorStop(0, "rgba(198,40,40,0)");
      grad.addColorStop(1, "rgba(198,40,40," + a + ")");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, 1080);
    }
  }

  // The stage banner: big letters that sweep in, hold, and fade.
  function drawBanner(ctx, game) {
    if (!game.banner) return;
    var t = game.banner.t;
    var a = t < 0.3 ? t / 0.3 : t > 1.7 ? Math.max(0, 1 - (t - 1.7) / 0.5) : 1;
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    var slide = (1 - Math.min(1, t / 0.3)) * -30;
    text(ctx, game.banner.text, W / 2, 300 + slide, 92, "#ffffff", "center", 900);
    ctx.restore();
  }

  // ---- screens ---------------------------------------------------------------

  function drawTitle(ctx, game) {
    text(ctx, "THE GREAT", W / 2, 196, 74, "#ffd94d", "center", 900);
    var bounce = Math.sin(game.time * 2.2) * 5;
    text(ctx, "GOBBLE ESCAPE", W / 2, 292 + bounce, 128, "#ffffff", "center", 900);
    plain(ctx, "Outrun the farmer. Dodge the oven. Beat the gate.", W / 2, 392, 30, "#fff8e1", "center");

    drawButton(ctx, BUTTONS.play, "▶  PLAY", true);
    // The hint sits on its own dark pill: pale text straight on the fence
    // line was unreadable.
    ctx.fillStyle = "rgba(22,28,34,0.66)";
    Art.rr(ctx, W / 2 - 110, 846, 220, 36, 14);
    ctx.fill();
    plain(ctx, "or press ENTER", W / 2, 864, 21, "rgba(255,248,225,0.85)", "center");

    panel(ctx, 596, 916, 728, 138);
    plain(ctx, "SPACE / W — jump, again mid-air to flap", W / 2, 941, 21, "#fff8e1", "center");
    plain(ctx, "S / ↓ — duck & dive      SHIFT / X — feather dash", W / 2, 973, 21, "#fff8e1", "center");
    plain(ctx, "P — pause      M — mute      Grab corn, build combos!", W / 2, 1005, 21, "#fff8e1", "center");
    plain(ctx, "Grab corn to fill GOBBLE — full meter = burst of speed!", W / 2, 1037, 21, "#fff8e1", "center");

    if (game.scene === "title") {
      // Screenshot scene only: a plausible best, pill-backed like the real
      // one below. Real play never invents a best — it shows the saved one.
      ctx.fillStyle = "rgba(22,28,34,0.66)";
      Art.rr(ctx, W / 2 - 130, 448, 260, 44, 14);
      ctx.fill();
      text(ctx, "BEST 8,460", W / 2, 470, 30, "#ffd94d", "center");
    } else if (game.high.score > 0) {
      text(ctx, "BEST: " + fmt(game.high.score) + (game.high.escaped ? "  ·  ESCAPED!" : ""), W / 2, 470, 32, "#ffd94d", "center");
    }
    drawMuteButton(ctx);
  }

  function drawPause(ctx, game) {
    ctx.fillStyle = "rgba(16,20,24,0.62)";
    ctx.fillRect(0, 0, W, 1080);
    text(ctx, "PAUSED", W / 2, 420, 96, "#ffffff", "center", 900);
    plain(ctx, "The farmer is catching his breath too.", W / 2, 496, 26, "#fff8e1", "center");
    drawButton(ctx, BUTTONS.resume, "RESUME", true);
    plain(ctx, "P / Esc — resume      R — restart the run", W / 2, 736, 22, "rgba(255,248,225,0.9)", "center");
    drawMuteButton(ctx);
  }

  function statsRows(ctx, game, cx, top) {
    var rows = [
      ["SCORE", fmt(game.score)],
      ["DISTANCE", Math.floor(game.distance / Config.PX_PER_METER) + " m"],
      ["TIME", fmtTime(game.runTime)],
      ["CORN", String(game.corn)],
      ["BEST COMBO", "x" + game.bestCombo]
    ];
    for (var i = 0; i < rows.length; i++) {
      plain(ctx, rows[i][0], cx - 200, top + i * 46, 24, "rgba(255,248,225,0.8)");
      text(ctx, rows[i][1], cx + 200, top + i * 46, 30, "#ffffff", "right");
    }
  }

  function drawCaught(ctx, game) {
    text(ctx, "CAUGHT!", W / 2, 170, 110, "#ef5350", "center", 900);
    plain(ctx, "The farmer finally has his Thanksgiving turkey…", W / 2, 248, 28, "#fff8e1", "center");
    panel(ctx, 660, 520, 600, 264);
    statsRows(ctx, game, W / 2, 566);
    if (game.newBest) text(ctx, "NEW BEST!", W / 2, 818, 34, "#ffd94d", "center");
    drawButton(ctx, BUTTONS.restart, "↻  RUN AGAIN", true);
    plain(ctx, "or press R", W / 2, 982, 21, "rgba(255,248,225,0.85)", "center");
    drawMuteButton(ctx);
  }

  function drawEscaped(ctx, game) {
    text(ctx, "ESCAPED!", W / 2, 170, 110, "#66bb6a", "center", 900);
    plain(ctx, "Through the freedom gate — no turkey on that table tonight!", W / 2, 248, 28, "#fff8e1", "center");
    panel(ctx, 660, 520, 600, 264);
    statsRows(ctx, game, W / 2, 566);
    if (game.newBest) text(ctx, "NEW BEST!", W / 2, 818, 34, "#ffd94d", "center");
    drawButton(ctx, BUTTONS.restart, "↻  RUN AGAIN", true);
    plain(ctx, "or press R", W / 2, 982, 21, "rgba(255,248,225,0.85)", "center");
    drawMuteButton(ctx);
  }

  G.Hud = {
    BUTTONS: BUTTONS,
    fmt: fmt,
    fmtTime: fmtTime,
    drawHUD: drawHUD,
    drawBanner: drawBanner,
    drawTitle: drawTitle,
    drawPause: drawPause,
    drawCaught: drawCaught,
    drawEscaped: drawEscaped,
    drawMuteButton: drawMuteButton
  };
})(window.GGE = window.GGE || {});
