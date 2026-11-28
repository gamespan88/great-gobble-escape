// main.js — the engine: canvas setup with DPR-aware letterbox scaling, a
// fixed-timestep loop (120 Hz simulation, rendered every animation
// frame), the state machine (title, play, pause, caught, escaped), the
// scoring and collision rules, high-score persistence, and the
// deterministic ?scene= screenshot modes.
(function (G) {
  "use strict";

  var Config = G.Config;
  var Art = G.Art;
  var Entities = G.Entities;
  var Level = G.Level;
  var Hud = G.Hud;
  var Input = G.Input;
  var Audio = G.Audio;
  var GY = Config.GROUND_Y;
  var STEP = 1 / 120;
  var HIGH_KEY = "great-gobble-escape-high";

  var canvas = null;
  var ctx = null;
  var view = { scale: 1, ox: 0, oy: 0 };

  function loadHigh() {
    try {
      var raw = window.localStorage.getItem(HIGH_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed.score === "number") return { score: parsed.score, escaped: !!parsed.escaped };
      }
    } catch (e) { /* private mode: play without a saved best */ }
    return { score: 0, escaped: false };
  }

  function saveHigh() {
    if (game.score > game.high.score) {
      game.high = { score: Math.floor(game.score), escaped: game.state === "escaped" };
      game.newBest = true;
      try { window.localStorage.setItem(HIGH_KEY, JSON.stringify(game.high)); } catch (e) { /* see loadHigh */ }
    }
  }

  function freshState() {
    return {
      state: "title", frozen: false, scene: null,
      time: 0, runTime: 0, distance: 0, speed: 0, effSpeed: 0, difficulty: 0,
      score: 0, combo: 0, comboTimer: 0, bestCombo: 0, corn: 0, gobble: 0, gobbleBurstT: 0,
      lives: Config.START_LIVES, dashCharges: Config.START_DASH, shield: false,
      cleanTime: 0, stageIdx: 0, banner: null,
      player: Entities.createPlayer(), farmer: Entities.createFarmer(),
      obstacles: [], pickups: [], spawner: null,
      rng: G.Random.create(1), shake: 0, hitStop: 0, newBest: false,
      high: loadHigh()
    };
  }

  var game = freshState();

  function startRun(seed) {
    var high = game.high;
    game = freshState();
    game.high = high;
    game.state = "play";
    game.rng = G.Random.create(seed);
    game.spawner = Level.createSpawner(game.rng);
    game.banner = { text: Config.STAGES[0].name, t: 0 };
    Entities.Particles.clear();
    Audio.ensure();
    Audio.startMusic();
  }

  // ---- the deterministic screenshot scenes -----------------------------------

  // A short feather trail behind the turkey, for the kitchen still: it
  // reads as a bird that has just burst past at full tilt.
  function seedFeatherTrail() {
    var cols = ["#c0392b", "#e67e22", "#f1c40f", "#d9a05b"];
    for (var f = 0; f < 4; f++) {
      Entities.Particles.push({
        kind: "feather", x: Config.PLAYER_X - 74 - f * 36, y: GY - 100 + (f % 2) * 32 - f * 5,
        vx: -26, vy: -6, life: f * 0.35, maxLife: 2.6, rot: f * 1.9, vr: 2,
        color: cols[f % cols.length], size: 1
      });
    }
  }

  // Three short speed streaks trailing the turkey, for the kitchen
  // still: the burst made visible. They ride the same particle list as
  // the feather trail and are re-seeded by updateFrozenScene.
  function seedSpeedStreaks() {
    var ys = [GY - 132, GY - 100, GY - 70];
    var lens = [64, 88, 54];
    for (var s = 0; s < 3; s++) {
      Entities.Particles.push({
        kind: "streak", x: Config.PLAYER_X - 66 - s * 30, y: ys[s],
        vx: -24, vy: 0, life: s * 0.3, maxLife: 2.6, rot: 0, vr: 0,
        color: "#ffffff", size: lens[s]
      });
    }
  }

  function setupScene(name, seed) {
    game.scene = name;
    game.rng = G.Random.create(seed);
    var rng = game.rng;
    if (name === "title") {
      game.state = "title";
    } else if (name === "kitchen") {
      game.state = "play";
      game.frozen = true;
      game.distance = 22500;
      game.stageIdx = 2;
      game.difficulty = Level.difficultyAt(game.distance);
      game.score = 3200 + (seed % 9) * 210;
      game.corn = 23;
      game.combo = 5;
      game.comboTimer = 2.6;
      game.gobble = 80;
      game.gobbleBurstT = 2.4; // the still catches a burst mid-burn
      game.bestCombo = 7;
      game.lives = 2;
      game.dashCharges = 1;
      game.runTime = 47.5;
      game.farmer.gap = 218;
      game.farmer.phase = 0.9; // legs caught mid-stride, like the turkey's
      game.player.runPhase = 2.3;
      var oven = Entities.makeObstacle("oven", game.distance + 706, rng);
      oven.cycleT = 2.3;
      oven.flame = 0.92;
      game.obstacles.push(oven);
      var knife = Entities.makeObstacle("knifeThrown", game.distance + 1030, rng);
      knife.state = "fly";
      knife.stateT = 0.22;
      var k = 0.52;
      knife.fx = knife.targetX + (1 - k) * 330;
      knife.fy = (GY - 430) + (GY - 46 - (GY - 430)) * (k * k);
      knife.rot = k * 5.2;
      game.obstacles.push(knife);
      game.obstacles.push(Entities.makeObstacle("knifeStuck", game.distance + 1420, rng));
      // Scene dressing, so the still tells the whole chase: the farmer is
      // caught mid-throw with his pin in the air, the pendulum knife hangs
      // mid-swing over its block, and the cat watches from the counter.
      game.farmer.throwing = 0.3;
      var pin = Entities.makeObstacle("pin", game.distance - 110, rng);
      pin.rot = 0.8;
      pin.lift = 160; // frozen in the air (real pins roll at lift 0)
      game.obstacles.push(pin);
      var swing = Entities.makeObstacle("knifeSwing", game.distance + 590, rng);
      swing.angle = 0.85; // the field updateObstacle writes in real play
      game.obstacles.push(swing);
      var cat = Entities.makeObstacle("cat", game.distance + 390, rng);
      cat.yOff = 356; // perched on the kitchen counter line (y 560)
      game.obstacles.push(cat);
      var arc = [64, 118, 158, 118];
      for (var i = 0; i < arc.length; i++) game.pickups.push(Entities.makePickup("corn", game.distance + 250 + i * 62, arc[i]));
      // A second short arc over the oven, so the trail reads end to end.
      var arc2 = [200, 236, 200];
      for (var j = 0; j < arc2.length; j++) game.pickups.push(Entities.makePickup("corn", game.distance + 670 + j * 66, arc2[j]));
      game.pickups.push(Entities.makePickup("pumpkin", game.distance + 170, 44));
      game.pickups.push(Entities.makePickup("feather", game.distance + 900, 168));
      seedFeatherTrail();
      seedSpeedStreaks();
    } else if (name === "caught") {
      game.state = "caught";
      game.distance = 21300;
      game.stageIdx = 2;
      game.score = 2740 + (seed % 7) * 160;
      game.corn = 19;
      game.bestCombo = 6;
      game.runTime = 51.8;
      game.lives = 0;
    } else if (name === "escaped") {
      game.state = "escaped";
      game.distance = Config.COURSE_LENGTH;
      game.stageIdx = 3;
      game.score = 6850 + (seed % 9) * 230;
      game.corn = 41;
      game.bestCombo = 11;
      game.runTime = 74.6;
      game.lives = 2;
      Entities.Particles.confetti(Config.PLAYER_X + 700, 320, rng);
    }
  }

  // ---- run events --------------------------------------------------------------

  function stumble() {
    var p = game.player;
    if (game.shield) {
      game.shield = false;
      p.invulnT = 1.2;
      game.farmer.gap = Math.max(Config.FARMER_CATCH_GAP + 30, game.farmer.gap - 70);
      game.hitStop = 0.05;
      game.shake = 9;
      Audio.shieldBreak();
      Entities.Particles.feathers(Config.PLAYER_X, p.y - 80, 6, game.rng);
      return;
    }
    game.lives--;
    game.combo = 0;
    game.comboTimer = 0;
    game.cleanTime = 0;
    game.farmer.gap = Math.max(24, game.farmer.gap - Config.STUMBLE_GAP_LOSS);
    p.invulnT = Config.STUMBLE_INVULN;
    game.hitStop = 0.09;
    game.shake = 16;
    Audio.hurt();
    Entities.Particles.feathers(Config.PLAYER_X, p.y - 80, 10, game.rng);
    if (game.lives <= 0) doCaught();
  }

  function doCaught() {
    if (game.state !== "play") return;
    game.state = "caught";
    Audio.stopMusic();
    Audio.caught();
    saveHigh();
  }

  function doEscaped() {
    if (game.state !== "play") return;
    game.state = "escaped";
    game.score += game.lives * 100; // a life bonus for a clean getaway
    Audio.stopMusic();
    Audio.escaped();
    Entities.Particles.confetti(Config.PLAYER_X + 640, 300, game.rng);
    saveHigh();
  }

  // Pickups feed the GOBBLE meter; at 100 the burst starts. While a burst
  // is burning the meter will not refill — pickups still score as usual.
  function addGobble(amount) {
    if (game.gobbleBurstT > 0) return;
    game.gobble = Math.min(100, game.gobble + amount);
    if (game.gobble >= 100) game.gobbleBurstT = Config.GOBBLE_BURST_TIME;
  }

  function collect(pk) {
    var sx = Entities.screenX(game, pk.x);
    if (pk.kind === "corn") {
      game.combo++;
      game.comboTimer = Config.COMBO_WINDOW;
      if (game.combo > game.bestCombo) game.bestCombo = game.combo;
      var mult = 1 + Math.min(game.combo, Config.COMBO_MAX_STEPS) * Config.COMBO_STEP;
      game.score += Math.round(Config.CORN_POINTS * mult);
      game.corn++;
      addGobble(Config.GOBBLE_CORN);
      Audio.pickup(game.combo);
      Entities.Particles.sparkle(sx, GY - pk.yOff, game.rng);
    } else if (pk.kind === "feather") {
      game.dashCharges = Math.min(Config.MAX_DASH, game.dashCharges + 1);
      addGobble(Config.GOBBLE_FEATHER);
      Audio.powerup();
      Entities.Particles.sparkle(sx, GY - pk.yOff, game.rng);
    } else if (pk.kind === "pumpkin") {
      game.shield = true;
      addGobble(Config.GOBBLE_PUMPKIN);
      Audio.powerup();
      Entities.Particles.sparkle(sx, GY - pk.yOff, game.rng);
    } else if (pk.kind === "pie") {
      game.lives = Math.min(Config.MAX_LIVES, game.lives + 1);
      Audio.powerup();
      Entities.Particles.sparkle(sx, GY - pk.yOff, game.rng);
    }
  }

  // ---- near misses --------------------------------------------------------------

  // The gap between two boxes: 0 when they touch or overlap, otherwise
  // the straight-line distance between their nearest edges.
  function boxGap(a, b) {
    var dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
    var dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    if (dx <= 0 && dy <= 0) return 0;
    var ex = Math.max(dx, 0), ey = Math.max(dy, 0);
    return Math.sqrt(ex * ex + ey * ey);
  }

  function awardNearMiss() {
    game.score += Config.NEAR_MISS_POINTS;
    addGobble(Config.NEAR_MISS_GOBBLE);
    Entities.Particles.popup(Config.PLAYER_X, game.player.y - 196, "CLOSE! +" + Config.NEAR_MISS_POINTS);
  }

  // Watch one hazard pass the turkey: remember its closest approach and
  // the side it came from, and when it has crossed fully to the other
  // side the pass is complete — a close one that never touched the
  // turkey pays out, once per obstacle.
  function trackNearMiss(o, pBox, boxes) {
    if (o.nearMissDone || boxes.length === 0) return;
    var min = Infinity, allLeft = true, allRight = true;
    for (var b = 0; b < boxes.length; b++) {
      var gap = boxGap(pBox, boxes[b]);
      if (gap < min) min = gap;
      if (boxes[b].x + boxes[b].w >= pBox.x) allLeft = false;
      if (boxes[b].x <= pBox.x + pBox.w) allRight = false;
    }
    if (min < o.nearMissMin) o.nearMissMin = min;
    var side = allLeft ? "left" : allRight ? "right" : null;
    if (!side) return;
    if (!o.nearMissSide) o.nearMissSide = side;
    else if (side !== o.nearMissSide) {
      o.nearMissDone = true;
      if (!o.hitPlayer && o.nearMissMin <= Config.NEAR_MISS_RANGE) awardNearMiss();
    }
  }

  // ---- simulation ---------------------------------------------------------------

  function updatePlay(dt) {
    if (game.hitStop > 0) { game.hitStop -= dt; return; }
    game.runTime += dt;
    game.difficulty = Level.difficultyAt(game.distance);
    game.speed = Math.min(Config.MAX_SPEED, Config.BASE_SPEED + (game.distance / Config.PX_PER_METER) * Config.SPEED_RAMP);
    game.effSpeed = game.speed * (game.player.dashT > 0 ? Config.DASH_SPEED_MULT : 1) * (game.gobbleBurstT > 0 ? Config.GOBBLE_SPEED_MULT : 1);
    game.distance += game.effSpeed * dt;
    game.score += (game.effSpeed * dt) / Config.PX_PER_METER;
    game.cleanTime += dt;
    if (game.comboTimer > 0) {
      game.comboTimer -= dt;
      if (game.comboTimer <= 0) game.combo = 0;
    }
    // GOBBLE BURST: the meter drains to empty over the burst's three
    // seconds, and the turkey sheds feathers the whole way.
    if (game.gobbleBurstT > 0) {
      game.gobbleBurstT = Math.max(0, game.gobbleBurstT - dt);
      game.gobble = (game.gobbleBurstT / Config.GOBBLE_BURST_TIME) * 100;
      if (game.rng.chance(dt * 14)) Entities.Particles.feathers(Config.PLAYER_X - 46, game.player.y - 76, 1, game.rng);
    }
    Level.checkStage(game);
    Level.updateSpawner(game.spawner, game);
    Entities.updatePlayer(game.player, dt, game);
    Entities.updateFarmer(game.farmer, dt, game);

    var pBox = Entities.playerHitbox(game.player);
    var i, o;
    for (i = game.obstacles.length - 1; i >= 0; i--) {
      o = game.obstacles[i];
      Entities.updateObstacle(o, dt, game);
      if (o.dead) { game.obstacles.splice(i, 1); continue; }
      var boxes = Entities.obstacleHitboxes(o, game);
      if (game.state === "play") trackNearMiss(o, pBox, boxes);
      if (game.player.invulnT <= 0 && game.player.dashT <= 0 && game.state === "play") {
        for (var b = 0; b < boxes.length; b++) {
          if (Entities.overlap(pBox, boxes[b])) { o.hitPlayer = true; stumble(); break; }
        }
      }
    }
    for (i = game.pickups.length - 1; i >= 0; i--) {
      var pk = game.pickups[i];
      if (pk.x < game.distance - 300) { game.pickups.splice(i, 1); continue; }
      if (Entities.overlap(pBox, Entities.pickupHitbox(pk, game))) {
        collect(pk);
        game.pickups.splice(i, 1);
      }
    }
    Entities.Particles.update(dt);
    if (game.farmer.gap <= Config.FARMER_CATCH_GAP) doCaught();
    if (game.distance >= Config.COURSE_LENGTH) doEscaped();
  }

  function updateFrozenScene(dt) {
    // The kitchen screenshot scene: the world holds still (game.time is
    // advanced centrally in update()), but the flame flickers, the farmer
    // breathes down the turkey's neck, and dust motes drift.
    if (Entities.Particles.list.length === 0) seedFeatherTrail();
    var streakAlive = false;
    for (var si = 0; si < Entities.Particles.list.length; si++) {
      if (Entities.Particles.list[si].kind === "streak") { streakAlive = true; break; }
    }
    if (!streakAlive) seedSpeedStreaks();
    var oven = game.obstacles[0];
    if (oven) oven.flame = 0.86 + Math.sin(game.time * 24) * 0.1 + Math.sin(game.time * 41) * 0.04;
    game.farmer.swing += dt * 0.5;
    game.player.squash = 1 + Math.sin(game.time * 2.4) * 0.015;
    Entities.Particles.update(dt);
  }

  function handleButtons() {
    if (Input.clickIn(Hud.BUTTONS.mute) || Input.wasPressed("KeyM")) {
      Audio.ensure();
      Audio.toggleMute();
      if (!Audio.isMuted()) Audio.click();
      return;
    }
    if (game.state === "title") {
      if (Input.clickIn(Hud.BUTTONS.play) || Input.wasPressed("Enter")) {
        Audio.click();
        startRun(Date.now());
      }
    } else if (game.state === "play" && !game.frozen) {
      if (Input.wasPressed("KeyP") || Input.wasPressed("Escape")) {
        game.state = "pause";
        Audio.stopMusic();
        Audio.click();
      }
    } else if (game.state === "pause") {
      if (Input.clickIn(Hud.BUTTONS.resume) || Input.wasPressed("KeyP") || Input.wasPressed("Escape")) {
        game.state = "play";
        Audio.startMusic();
        Audio.click();
      } else if (Input.wasPressed("KeyR")) {
        startRun(Date.now());
      }
    } else if (game.state === "caught" || game.state === "escaped") {
      if (Input.clickIn(Hud.BUTTONS.restart) || Input.confirmPressed()) {
        Audio.click();
        startRun(Date.now());
      }
    }
  }

  function update(dt) {
    game.time += dt;
    handleButtons();
    if (game.banner) {
      game.banner.t += dt;
      if (game.banner.t > 2.3) game.banner = null;
    }
    game.shake = Math.max(0, game.shake - dt * 46);
    if (game.state === "play") {
      if (game.frozen) updateFrozenScene(dt);
      else updatePlay(dt);
    } else if (game.state === "title" || game.state === "caught" || game.state === "escaped") {
      Entities.Particles.update(dt);
      if (game.state === "escaped" && game.rng.chance(dt * 0.7)) {
        Entities.Particles.confetti(Config.PLAYER_X + 640, 300, game.rng);
      }
    }
  }

  // ---- rendering ------------------------------------------------------------------

  function stageForDisplay() {
    return Config.STAGES[game.stageIdx];
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#10151b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    if (game.shake > 0.2) {
      ctx.translate(Math.sin(game.time * 91) * game.shake * 0.5, Math.cos(game.time * 83) * game.shake * 0.4);
    }
    var stage = stageForDisplay();
    var scroll = game.state === "title" ? game.time * 36 : game.distance;
    Art.drawBackground(ctx, stage, scroll, game.time);

    if (game.state === "title") {
      // Dust at their feet and legs caught mid-stride: a chase, not a portrait.
      ctx.fillStyle = "rgba(170,140,95,0.45)";
      Art.ellipse(ctx, 548, GY + 6, 27, 8, 0);
      ctx.fill();
      Art.ellipse(ctx, 516, GY + 11, 18, 6, 0);
      ctx.fill();
      Art.ellipse(ctx, 580, GY + 12, 15, 5, 0);
      ctx.fill();
      Art.ellipse(ctx, 1596, GY + 6, 27, 8, 0);
      ctx.fill();
      Art.ellipse(ctx, 1562, GY + 11, 18, 6, 0);
      ctx.fill();
      Art.ellipse(ctx, 1628, GY + 12, 15, 5, 0);
      ctx.fill();
      Art.drawTurkey(ctx, { x: 590, y: GY, phase: 0.9, t: game.time, airborne: false, ducking: false, squash: 1, pose: "proud" });
      Art.drawFarmer(ctx, { x: 1640, y: GY, phase: 2.4, swing: game.time * 1.3, throwing: false, netDown: false });
      // A glint on the cleaver's tip, placed with drawFarmer's own arm
      // maths (shoulder pivot, swing rotation, grip offset) so the
      // sparkle rides the blade as it swings.
      var armRot = 0.7 + Math.sin(game.time * 1.3 * Math.PI * 2) * 0.75;
      var tipX = 1674 + 73.8 * Math.cos(armRot) - 90.9 * Math.sin(armRot);
      var tipY = (GY - 184) + 73.8 * Math.sin(armRot) + 90.9 * Math.cos(armRot);
      ctx.save();
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(game.time * 3.1);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      Art.line(ctx, tipX - 9, tipY, tipX + 9, tipY);
      ctx.stroke();
      Art.line(ctx, tipX, tipY - 9, tipX, tipY + 9);
      ctx.stroke();
      ctx.restore();
      Hud.drawTitle(ctx, game);
      return;
    }

    if (game.state === "caught") {
      Art.drawTurkey(ctx, { x: 400, y: GY + 8, phase: 0, t: game.time, airborne: false, ducking: false, squash: 0.92, pose: "dizzy" });
      Art.drawNet(ctx, 400, GY, game.time);
      // Phase pi/2 plants his stride wide and reaches his net-side arm
      // back toward the net, hand at (522, GY - 112).
      Art.drawFarmer(ctx, { x: 592, y: GY, phase: Math.PI / 2, swing: 0, throwing: false, netDown: true });
      // The rope in that hand runs to the top of the net, sagging a
      // little as it crosses just above the mesh.
      ctx.strokeStyle = "rgba(121,85,72,0.9)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(522, GY - 112);
      ctx.quadraticCurveTo(461, GY - 104, 400, GY - 118);
      ctx.stroke();
      // And he says so: a bubble clear of the title above and the
      // stats panel to the right, its tail pointing at his hat.
      ctx.fillStyle = "#fff8e1";
      Art.poly(ctx, [540, GY - 356, 576, GY - 356, 600, GY - 316]);
      ctx.fill();
      Art.rr(ctx, 434, GY - 404, 176, 54, 16);
      ctx.fill();
      ctx.strokeStyle = "rgba(24,20,16,0.85)";
      ctx.lineWidth = 3;
      Art.rr(ctx, 434, GY - 404, 176, 54, 16);
      ctx.stroke();
      ctx.font = "900 30px 'Trebuchet MS', Verdana, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(24,20,16,0.85)";
      ctx.strokeText("GOTCHA!", 522, GY - 377);
      ctx.fillStyle = "#c62828";
      ctx.fillText("GOTCHA!", 522, GY - 377);
      Entities.Particles.draw(ctx);
      Hud.drawCaught(ctx, game);
      return;
    }

    if (game.state === "escaped") {
      // Left behind at the fence line: the farmer, half size and furious,
      // shaking his cleaver at the one that got away.
      ctx.save();
      ctx.translate(250, GY);
      ctx.scale(0.55, 0.55);
      ctx.translate(-250, -GY);
      Art.drawFarmer(ctx, { x: 250, y: GY, phase: 0.7, swing: 0.3, throwing: true, netDown: false });
      ctx.restore();
      ctx.fillStyle = "#fff8e1";
      Art.circle(ctx, 250, GY - 178, 17);
      ctx.fill();
      ctx.strokeStyle = "rgba(24,20,16,0.85)";
      ctx.lineWidth = 3;
      Art.circle(ctx, 250, GY - 178, 17);
      ctx.stroke();
      ctx.fillStyle = "#c62828";
      ctx.font = "900 26px 'Trebuchet MS', Verdana, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", 250, GY - 176);
      Art.drawGate(ctx, 1470, game.time);
      Art.drawTurkey(ctx, { x: 1300, y: GY, phase: 0, t: game.time, airborne: false, ducking: false, squash: 1, pose: "proud" });
      Entities.Particles.draw(ctx);
      Hud.drawEscaped(ctx, game);
      return;
    }

    // Play and pause: the gate, the pickups, the hazards, the chase.
    var gateX = Config.PLAYER_X + (Config.COURSE_LENGTH - game.distance);
    if (gateX < Config.DESIGN_W + 340) Art.drawGate(ctx, gateX, game.time);
    var i;
    for (i = 0; i < game.pickups.length; i++) Entities.drawPickup(ctx, game.pickups[i], game);
    for (i = 0; i < game.obstacles.length; i++) Entities.drawObstacle(ctx, game.obstacles[i], game);
    Entities.drawFarmer(ctx, game.farmer, game);
    Entities.drawPlayer(ctx, game.player, game);
    Entities.Particles.draw(ctx);
    Hud.drawHUD(ctx, game);
    Hud.drawBanner(ctx, game);
    Hud.drawMuteButton(ctx);
    if (game.state === "pause") Hud.drawPause(ctx, game);
  }

  // ---- boot and loop -----------------------------------------------------------------

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    view.scale = Math.min(canvas.width / Config.DESIGN_W, canvas.height / Config.DESIGN_H);
    view.ox = (canvas.width - Config.DESIGN_W * view.scale) / 2;
    view.oy = (canvas.height - Config.DESIGN_H * view.scale) / 2;
  }

  function toDesign(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var px = (clientX - rect.left) * (canvas.width / rect.width);
    var py = (clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
  }

  function parseScene() {
    try {
      var q = new URLSearchParams(window.location.search);
      var name = q.get("scene");
      if (!name) return null;
      var seed = parseInt(q.get("seed") || "7", 10);
      return { name: name, seed: isNaN(seed) ? 7 : seed };
    } catch (e) {
      return null;
    }
  }

  function init() {
    canvas = document.getElementById("game");
    ctx = canvas.getContext("2d");
    Input.init(canvas);
    Input.toDesign = toDesign;
    Input.onFirstGesture = function () { Audio.ensure(); };
    window.addEventListener("resize", resize);
    resize();
    var scene = parseScene();
    if (scene) setupScene(scene.name, scene.seed);
    var last = performance.now();
    var acc = 0;
    function frame(now) {
      var dtMs = now - last;
      last = now;
      if (dtMs > 120) dtMs = 120;
      acc += dtMs / 1000;
      while (acc >= STEP) {
        update(STEP);
        acc -= STEP;
        // Clear the pressed/click queues after EACH step, not once per frame: at 120 Hz two steps share one frame, and a queue cleared only per frame would let both steps see the same press (P toggled pause twice).
        Input.endFrame();
      }
      render();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  // Live access to the current state object (startRun replaces it, so a
  // plain assignment would go stale after the first run).
  Object.defineProperty(G, "Game", { get: function () { return game; } });
})(window.GGE = window.GGE || {});
