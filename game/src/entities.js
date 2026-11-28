// entities.js — the living things: the player turkey's physics, the
// farmer's pursuit, every obstacle and pickup with its behaviour and
// hitbox, and the particle system. World objects live in course pixels;
// screenX() converts to screen space against the player's distance.
(function (G) {
  "use strict";

  var Config = G.Config;
  var Art = G.Art;
  var Audio = G.Audio;
  var GY = Config.GROUND_Y;

  function screenX(game, worldX) { return Config.PLAYER_X + (worldX - game.distance); }
  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  // Shrink a box toward its centre: forgiving hitboxes feel fair.
  function shrink(box, f) {
    var dx = box.w * (1 - f) / 2;
    var dy = box.h * (1 - f) / 2;
    return { x: box.x + dx, y: box.y + dy, w: box.w * f, h: box.h * f };
  }

  // ---- the turkey ------------------------------------------------------------

  function createPlayer() {
    return {
      y: GY, vy: 0, grounded: true, flapUsed: false,
      ducking: false, dashT: 0, invulnT: 0,
      runPhase: 0, squash: 1, coyoteT: 0, bufferT: 0, wasGrounded: true
    };
  }

  function updatePlayer(p, dt, game) {
    var Input = G.Input;
    // Jump buffering and coyote time make the controls feel kind.
    if (Input.jumpPressed()) p.bufferT = 0.12; else p.bufferT = Math.max(0, p.bufferT - dt);
    if (p.grounded) p.coyoteT = 0.1; else p.coyoteT = Math.max(0, p.coyoteT - dt);

    if (p.bufferT > 0) {
      if (p.grounded || p.coyoteT > 0) {
        p.vy = Config.JUMP_VEL;
        p.grounded = false;
        p.coyoteT = 0;
        p.bufferT = 0;
        p.squash = 1.18;
        Audio.jump();
        Particles.dust(Config.PLAYER_X - 20, GY, 5, game.rng);
      } else if (!p.flapUsed) {
        p.vy = Config.FLAP_VEL;
        p.flapUsed = true;
        p.bufferT = 0;
        Audio.flap();
        Particles.feathers(Config.PLAYER_X - 30, p.y - 70, 4, game.rng);
      }
    }

    p.ducking = Input.duckDown();
    p.vy += Config.GRAVITY * dt;
    if (!p.grounded && p.ducking) p.vy += Config.DUCK_FAST_FALL * dt;
    if (p.vy > 1500) p.vy = 1500;
    p.y += p.vy * dt;

    if (p.y >= GY) {
      if (!p.wasGrounded && p.vy > 500) {
        p.squash = 0.7; // a proper landing thump
        Particles.dust(Config.PLAYER_X - 16, GY, 6, game.rng);
      }
      p.y = GY;
      p.vy = 0;
      p.grounded = true;
      p.flapUsed = false;
    } else {
      p.grounded = false;
    }
    p.wasGrounded = p.grounded;

    // Dash: spends a feather charge, bursts the scroll speed, grants mercy.
    if (Input.dashPressed() && game.dashCharges > 0 && p.dashT <= 0) {
      game.dashCharges--;
      p.dashT = Config.DASH_TIME;
      Audio.dash();
      Particles.feathers(Config.PLAYER_X - 40, p.y - 80, 7, game.rng);
    }
    p.dashT = Math.max(0, p.dashT - dt);
    p.invulnT = Math.max(0, p.invulnT - dt);

    // Squash eases back to neutral; the run cycle follows the scroll speed.
    p.squash += (1 - p.squash) * Math.min(1, dt * 11);
    if (p.grounded) {
      p.runPhase += dt * (game.effSpeed / 26);
      if (game.rng.chance(dt * 6)) Particles.dust(Config.PLAYER_X - 44, GY, 1, game.rng);
    }
  }

  function playerHitbox(p) {
    var h = p.ducking && p.grounded ? 92 : 148;
    if (!p.grounded && p.ducking) h = 118;
    return shrink({ x: Config.PLAYER_X - 44, y: p.y - h, w: 92, h: h }, 0.74);
  }

  function drawPlayer(ctx, p, game) {
    // Mercy invulnerability blinks; dashing leaves a feather trail.
    if (p.invulnT > 0 && p.dashT <= 0 && Math.floor(game.time * 14) % 2 === 0) return;
    Art.drawTurkey(ctx, {
      x: Config.PLAYER_X, y: p.y, phase: p.runPhase, t: game.time,
      airborne: !p.grounded, ducking: p.ducking && p.grounded,
      squash: p.squash, pose: "run"
    });
    if (game.shield) Art.drawShieldBubble(ctx, Config.PLAYER_X + 2, p.y - 78, game.time);
  }

  // ---- the farmer --------------------------------------------------------------

  function createFarmer() {
    return { gap: Config.FARMER_START_GAP, phase: 0, swing: 0, throwCd: 3.2, throwing: 0 };
  }

  function updateFarmer(f, dt, game) {
    // Pressure always; recovery only while the turkey runs clean. This is
    // the whole chase: stumble and he is suddenly much, much closer.
    f.gap -= Config.FARMER_PRESSURE * dt * (1 + game.difficulty * 0.9);
    if (game.cleanTime > Config.CLEAN_STREAK_TO_RECOVER) f.gap += Config.FARMER_RECOVER * dt;
    if (game.player.dashT > 0) f.gap += 130 * dt; // a dash leaves him eating feathers
    if (f.gap > Config.FARMER_MAX_GAP) f.gap = Config.FARMER_MAX_GAP;
    f.phase += dt * (game.effSpeed / 24);
    f.swing += dt * (1.1 + game.difficulty * 0.5);
    f.throwing = Math.max(0, f.throwing - dt);

    // When close enough he bowls a rolling pin under the turkey's feet.
    f.throwCd -= dt;
    if (f.throwCd <= 0 && f.gap < 480 && game.state === "play") {
      f.throwCd = game.rng.range(3.4, 5.0) - game.difficulty * 0.7;
      f.throwing = 0.38;
      Audio.throwWhoosh();
      // The pin starts at the farmer's hands, just ahead of his position.
      game.obstacles.push(makeObstacle("pin", game.distance - f.gap + 60, game.rng));
    }
  }

  function farmerScreenX(f) { return Config.PLAYER_X - f.gap; }

  function drawFarmer(ctx, f, game) {
    Art.drawFarmer(ctx, {
      x: farmerScreenX(f), y: GY, phase: f.phase,
      swing: f.swing, throwing: f.throwing > 0, netDown: false
    });
  }

  // ---- obstacles -----------------------------------------------------------------

  var OVEN_PERIOD = 2.7, OVEN_WARN_AT = 1.3, OVEN_FIRE_AT = 1.95;

  function makeObstacle(kind, x, rng) {
    var o = {
      kind: kind, x: x, dead: false, t: rng.range(0, 10),
      // Near-miss bookkeeping (main.js scores it): the closest this
      // hazard ever came to the turkey, the side it approached from,
      // whether the pass is already scored, and whether it drew blood.
      nearMissMin: Infinity, nearMissSide: null, nearMissDone: false, hitPlayer: false
    };
    if (kind === "oven") { o.cycleT = rng.range(0, OVEN_PERIOD); o.warned = false; }
    if (kind === "knifeSwing") { o.swingT = rng.range(0, 1.7); }
    if (kind === "knifeThrown") { o.state = "shadow"; o.stateT = 0; o.targetX = x; o.fx = 0; o.fy = 0; o.rot = 0; }
    if (kind === "cat") { o.state = "sit"; o.stateT = rng.range(0.4, 1.4); o.yOff = 0; o.crouch = 0; }
    if (kind === "pin") { o.rot = 0; }
    return o;
  }

  function updateObstacle(o, dt, game) {
    o.t += dt;
    var sx = screenX(game, o.x);
    if (sx < -420 || o.x < game.distance - 500) { o.dead = true; return; }
    if (o.kind === "oven") {
      var before = o.cycleT;
      o.cycleT = (o.cycleT + dt) % OVEN_PERIOD;
      if (o.cycleT < before) o.warned = false;
      if (o.cycleT >= OVEN_WARN_AT && o.cycleT < OVEN_FIRE_AT && !o.warned && sx < 1500 && sx > -200) {
        o.warned = true;
        Audio.warn();
      }
      o.flame = 0;
      if (o.cycleT >= OVEN_FIRE_AT) {
        var ft = o.cycleT - OVEN_FIRE_AT;
        o.flame = Math.min(1, ft / 0.1) * Math.min(1, (OVEN_PERIOD - o.cycleT) / 0.14 + 0.2);
      }
      o.warnGlow = o.cycleT >= OVEN_WARN_AT && o.cycleT < OVEN_FIRE_AT;
    } else if (o.kind === "knifeSwing") {
      o.swingT += dt;
      o.angle = Math.sin(o.swingT * (Math.PI * 2 / 1.7)) * 1.02;
    } else if (o.kind === "knifeThrown") {
      o.stateT += dt;
      if (o.state === "shadow" && o.stateT > 0.55) { o.state = "fly"; o.stateT = 0; Audio.throwWhoosh(); }
      else if (o.state === "fly") {
        var k = Math.min(1, o.stateT / 0.42);
        o.fx = o.targetX + (1 - k) * 330;
        o.fy = (GY - 430) + (GY - 46 - (GY - 430)) * (k * k);
        o.rot = k * 5.2;
        if (k >= 1) { o.state = "stuck"; o.stateT = 0; Particles.dust(screenX(game, o.targetX), GY, 4, game.rng); }
      } else if (o.state === "stuck" && o.stateT > 1.5) { o.state = "fade"; o.stateT = 0; }
      else if (o.state === "fade" && o.stateT > 0.3) o.dead = true;
    } else if (o.kind === "cat") {
      updateCat(o, dt, game, sx);
    } else if (o.kind === "pin") {
      o.x += (game.effSpeed + 265) * dt;
      o.rot += dt * 10;
      if (o.x > game.distance + 980) o.dead = true;
    }
  }

  function updateCat(o, dt, game, sx) {
    o.stateT -= dt;
    if (o.state === "sit") {
      o.crouch = Math.max(0, o.crouch - dt * 4);
      if (sx < 560 && sx > 200 && o.stateT <= 0) { o.state = "crouch"; o.stateT = 0.45; }
    } else if (o.state === "crouch") {
      o.crouch = Math.min(1, o.crouch + dt * 3.4);
      if (o.stateT <= 0) { o.state = "pounce"; o.stateT = 0.55; Audio.throwWhoosh(); }
    } else if (o.state === "pounce") {
      var k = 1 - Math.max(0, o.stateT) / 0.55;
      o.x -= 330 * dt;
      o.yOff = Math.sin(Math.min(1, k) * Math.PI) * 95;
      if (o.stateT <= 0) { o.state = "sit"; o.stateT = game.rng.range(1.2, 2.2); o.yOff = 0; o.crouch = 0; }
    }
  }

  // The dangerous boxes of an obstacle, in screen space; [] when harmless.
  function obstacleHitboxes(o, game) {
    var sx = screenX(game, o.x);
    switch (o.kind) {
      case "oven": {
        var boxes = [shrink({ x: sx + 6, y: GY - 170, w: 176, h: 170 }, 0.86)];
        if (o.flame > 0.35) {
          var len = o.flame * 265;
          boxes.push({ x: sx - len + 6, y: GY - 128, w: len, h: 84 });
        }
        return boxes;
      }
      case "knifeStuck": return [shrink({ x: sx - 15, y: GY - 80, w: 30, h: 80 }, 0.8)];
      case "knifeSwing": {
        var pivotX = sx + 38, pivotY = GY - 233;
        var bx = pivotX + Math.sin(o.angle) * 150;
        var by = pivotY + Math.cos(o.angle) * 150;
        if (by < GY - 196) return [];
        return [{ x: bx - 34, y: by - 34, w: 68, h: 68 }];
      }
      case "knifeThrown": {
        if (o.state === "fly") {
          var fsx = screenX(game, o.fx);
          return [{ x: fsx - 30, y: o.fy - 16, w: 60, h: 32 }];
        }
        if (o.state === "stuck") return [shrink({ x: sx - 15, y: GY - 80, w: 30, h: 80 }, 0.8)];
        return [];
      }
      case "hayfork": return [shrink({ x: sx - 18, y: GY - 152, w: 42, h: 152 }, 0.8)];
      case "bucket": return [shrink({ x: sx - 27, y: GY - 52, w: 54, h: 52 }, 0.85)];
      case "cat": return [shrink({ x: sx - 46, y: GY - o.yOff - 68, w: 92, h: 64 }, 0.8)];
      case "pin": return [shrink({ x: sx - 38, y: GY - 42, w: 76, h: 42 }, 0.85)];
      default: return [];
    }
  }

  function drawObstacle(ctx, o, game) {
    var sx = screenX(game, o.x);
    if (sx < -460 || sx > G.Config.DESIGN_W + 460) return;
    switch (o.kind) {
      case "oven": Art.drawOven(ctx, { x: sx, flame: o.flame || 0, warn: !!o.warnGlow, t: game.time }); break;
      case "knifeStuck": Art.drawKnifeStuck(ctx, sx, game.time); break;
      case "knifeSwing": Art.drawKnifeSwing(ctx, { x: sx, angle: o.angle || 0 }); break;
      case "knifeThrown": drawKnifeThrown(ctx, o, game); break;
      case "hayfork": Art.drawHayFork(ctx, sx); break;
      case "bucket": Art.drawBucket(ctx, sx); break;
      case "cat": Art.drawCat(ctx, { x: sx, y: GY - o.yOff, crouch: o.crouch || 0, t: game.time }); break;
      case "pin": Art.drawRollingPin(ctx, { x: sx, y: GY - 20 - (o.lift || 0), rot: o.rot || 0 }); break;
    }
  }

  function drawKnifeThrown(ctx, o, game) {
    if (o.state === "shadow") {
      // The telegraph: a shadow swelling on the ground where it will land.
      var k = Math.min(1, o.stateT / 0.55);
      var sx = screenX(game, o.targetX);
      ctx.fillStyle = "rgba(198,40,40," + (0.25 + k * 0.4) + ")";
      Art.ellipse(ctx, sx, GY + 8, 14 + k * 30, 5 + k * 4, 0);
      ctx.fill();
      ctx.fillStyle = "rgba(198,40,40," + (0.5 + k * 0.5) + ")";
      Art.star(ctx, sx, GY - 66 - k * 10, 11 + Math.sin(game.time * 16) * 2);
      ctx.fill();
    } else if (o.state === "fly") {
      Art.drawKnifeThrown(ctx, { x: screenX(game, o.fx), y: o.fy, rot: o.rot, shadow: 1 - Math.abs(o.fy - GY) / 430 });
    } else {
      ctx.save();
      if (o.state === "fade") ctx.globalAlpha = Math.max(0, 1 - o.stateT / 0.3);
      Art.drawKnifeStuck(ctx, screenX(game, o.targetX), game.time);
      ctx.restore();
    }
  }

  // ---- pickups -----------------------------------------------------------------

  function makePickup(kind, x, heightAboveGround) {
    // The wobble phase derives from the course position, never from
    // Math.random: a seeded run must stay reproducible end to end.
    return { kind: kind, x: x, yOff: heightAboveGround, taken: false, t: (x % 628) / 100 };
  }

  function pickupHitbox(pk, game) {
    var sx = screenX(game, pk.x);
    var sy = GY - pk.yOff;
    var r = pk.kind === "corn" ? 24 : 30;
    return { x: sx - r, y: sy - r, w: r * 2, h: r * 2 };
  }

  function drawPickup(ctx, pk, game) {
    var sx = screenX(game, pk.x);
    if (sx < -80 || sx > G.Config.DESIGN_W + 80) return;
    var sy = GY - pk.yOff;
    switch (pk.kind) {
      case "corn": Art.drawCorn(ctx, sx, sy, game.time); break;
      case "feather": Art.drawFeatherPickup(ctx, sx, sy, game.time); break;
      case "pumpkin": Art.drawPumpkin(ctx, sx, sy, game.time); break;
      case "pie": Art.drawPie(ctx, sx, sy, game.time); break;
    }
  }

  // ---- particles -----------------------------------------------------------------

  var Particles = {
    list: [],
    clear: function () { Particles.list = []; },
    push: function (p) { if (Particles.list.length < 420) Particles.list.push(p); },
    feathers: function (x, y, n, rng) {
      var cols = [G.Config.COLORS.featherA, G.Config.COLORS.featherB, G.Config.COLORS.featherC, "#d9a05b"];
      for (var i = 0; i < n; i++) {
        Particles.push({
          kind: "feather", x: x + rng.range(-16, 16), y: y + rng.range(-16, 16),
          vx: rng.range(-90, 30), vy: rng.range(-160, -30),
          life: 0, maxLife: rng.range(0.7, 1.3), rot: rng.range(0, 6.3), vr: rng.range(-4, 4),
          color: cols[rng.int(0, cols.length - 1)], size: rng.range(0.7, 1.2)
        });
      }
    },
    dust: function (x, y, n, rng) {
      for (var i = 0; i < n; i++) {
        Particles.push({
          kind: "dust", x: x + rng.range(-10, 14), y: y - rng.range(0, 8),
          vx: rng.range(-120, -40), vy: rng.range(-46, -8),
          life: 0, maxLife: rng.range(0.3, 0.6), rot: 0, vr: 0,
          color: "rgba(160,130,90,1)", size: rng.range(3, 8)
        });
      }
    },
    // A floating score popup: rises, fades, and is gone inside a second.
    popup: function (x, y, str) {
      Particles.push({
        kind: "text", x: x, y: y, vx: 0, vy: -56,
        life: 0, maxLife: 0.95, rot: 0, vr: 0,
        color: "#ffd94d", size: 27, text: str
      });
    },
    sparkle: function (x, y, rng) {
      for (var i = 0; i < 6; i++) {
        Particles.push({
          kind: "spark", x: x, y: y, vx: rng.range(-70, 70), vy: rng.range(-90, 20),
          life: 0, maxLife: rng.range(0.3, 0.55), rot: rng.range(0, 3), vr: rng.range(-6, 6),
          color: "#ffd94d", size: rng.range(5, 9)
        });
      }
    },
    confetti: function (x, y, rng) {
      var cols = ["#ef5350", "#ffee58", "#66bb6a", "#42a5f5", "#ab47bc", "#ffa726"];
      for (var i = 0; i < 90; i++) {
        Particles.push({
          kind: "confetti", x: x + rng.range(-260, 260), y: y - rng.range(0, 160),
          vx: rng.range(-60, 60), vy: rng.range(-30, 60),
          life: 0, maxLife: rng.range(1.4, 2.6), rot: rng.range(0, 6.3), vr: rng.range(-7, 7),
          color: cols[rng.int(0, cols.length - 1)], size: rng.range(5, 10)
        });
      }
    },
    update: function (dt) {
      var list = Particles.list;
      for (var i = list.length - 1; i >= 0; i--) {
        var p = list[i];
        p.life += dt;
        if (p.life >= p.maxLife) { list.splice(i, 1); continue; }
        if (p.kind === "feather") {
          p.vy = Math.min(p.vy + 130 * dt, 44); // feathers flutter down slowly
          p.x += (p.vx + Math.sin((p.life + p.rot) * 7) * 30) * dt;
        } else if (p.kind === "confetti") {
          p.vy = Math.min(p.vy + 160 * dt, 90);
          p.x += (p.vx + Math.sin((p.life + p.rot) * 5) * 36) * dt;
        } else if (p.kind === "spark") {
          p.vy += 60 * dt;
        }
        p.x += p.vx * dt * (p.kind === "dust" ? 1 : 0.4);
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
      }
    },
    draw: function (ctx) {
      var list = Particles.list;
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        var a = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, a);
        if (p.kind === "feather") Art.drawFeatherBit(ctx, p.x, p.y, p.rot, p.color, p.size);
        else if (p.kind === "dust") {
          ctx.fillStyle = "rgba(170,140,95,0.5)";
          Art.circle(ctx, p.x, p.y, p.size * (1 + p.life * 1.6));
          ctx.fill();
        } else if (p.kind === "spark") {
          ctx.fillStyle = p.color;
          Art.star(ctx, p.x, p.y, p.size);
          ctx.fill();
        } else if (p.kind === "streak") {
          // A speed streak: one pale horizontal dash, tip at (p.x, p.y).
          ctx.strokeStyle = "rgba(255,255,255,0.6)";
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          Art.line(ctx, p.x - p.size, p.y, p.x, p.y);
          ctx.stroke();
        } else if (p.kind === "text") {
          ctx.font = "900 " + p.size + "px 'Trebuchet MS', Verdana, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 5;
          ctx.strokeStyle = "rgba(24,20,16,0.85)";
          ctx.strokeText(p.text, p.x, p.y);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, p.x, p.y);
        } else {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        }
        ctx.restore();
      }
    }
  };

  G.Entities = {
    screenX: screenX,
    overlap: overlap,
    createPlayer: createPlayer,
    updatePlayer: updatePlayer,
    playerHitbox: playerHitbox,
    drawPlayer: drawPlayer,
    createFarmer: createFarmer,
    updateFarmer: updateFarmer,
    farmerScreenX: farmerScreenX,
    drawFarmer: drawFarmer,
    makeObstacle: makeObstacle,
    updateObstacle: updateObstacle,
    obstacleHitboxes: obstacleHitboxes,
    drawObstacle: drawObstacle,
    makePickup: makePickup,
    pickupHitbox: pickupHitbox,
    drawPickup: drawPickup,
    Particles: Particles
  };
})(window.GGE = window.GGE || {});
