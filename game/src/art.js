// art.js — every picture in the game is drawn here, procedurally, with
// canvas vector shapes: no image files at all. The cast (turkey, farmer),
// the hazards (oven, carving knives, hay fork, bucket, cat), the pickups,
// and the layered parallax backdrop of each of the four stages.
(function (G) {
  "use strict";

  var C = G.Config.COLORS;
  var W = G.Config.DESIGN_W;
  var H = G.Config.DESIGN_H;
  var GROUND_Y = G.Config.GROUND_Y;

  // ---- small shape helpers -------------------------------------------------

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function ellipse(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
  }

  function circle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }

  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
  }

  function line(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }

  // A five-pointed star centred on (x, y).
  function star(ctx, x, y, r) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 === 0 ? r : r * 0.45;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var px = x + Math.cos(a) * rad;
      var py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // ---- the turkey ----------------------------------------------------------
  // Origin: the feet, on the ground. o.phase drives the run cycle, o.t the
  // ambient clock (tail sway, blinking), o.pose picks run/proud/dizzy.

  function drawTurkeyFeathers(ctx, t, spread) {
    var cols = [C.featherA, C.featherB, C.featherC, C.featherB, C.featherA];
    for (var i = 0; i < 5; i++) {
      var a = -0.5 + i * 0.26 + Math.sin(t * 3 + i * 1.3) * 0.05;
      var len = 58 + (i === 2 ? 10 : 0);
      ctx.save();
      ctx.translate(-46, -96);
      ctx.rotate(a - spread);
      ctx.fillStyle = cols[i];
      ellipse(ctx, -len / 2, 0, len / 2, 13, 0);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.18)";
      ctx.lineWidth = 2;
      line(ctx, 0, 0, -len + 6, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawTurkey(ctx, o) {
    var duck = o.ducking ? 1 : 0;
    var bodyY = -74 + duck * 22;
    var bodyTilt = o.airborne ? -0.12 : (o.ducking ? 0.22 : Math.sin(o.phase * 2) * 0.03);
    // A soft contact shadow grounds the bird; it shrinks as it jumps.
    var airH = Math.max(0, GROUND_Y - o.y);
    ctx.fillStyle = "rgba(0,0,0," + Math.max(0.05, 0.22 - airH * 0.0006) + ")";
    ellipse(ctx, o.x, GROUND_Y + 9, Math.max(30, 62 - airH * 0.09), 10, 0);
    ctx.fill();
    ctx.save();
    ctx.translate(o.x, o.y);
    if (o.pose === "dizzy") ctx.rotate(-0.16);
    var squash = o.squash || 1;
    ctx.scale(2 - squash > 1.18 ? 1.18 : 2 - squash, squash);

    // Legs: orange sticks with three-toed feet, scissoring as it runs.
    ctx.strokeStyle = C.cornDark;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    var legSwing = o.airborne ? 0 : Math.sin(o.phase) * 20;
    var liftA = o.airborne ? -10 : Math.max(0, Math.sin(o.phase)) * 12;
    var liftB = o.airborne ? -4 : Math.max(0, -Math.sin(o.phase)) * 12;
    if (o.pose === "dizzy") { legSwing = 6; liftA = 2; liftB = 0; }
    line(ctx, -8, -44, -14 - legSwing * 0.4, -liftA - 2);
    ctx.stroke();
    line(ctx, 12, -44, 16 + legSwing * 0.4, -liftB - 2);
    ctx.stroke();
    ctx.lineWidth = 4;
    line(ctx, -14 - legSwing * 0.4, -liftA - 2, -22 - legSwing * 0.4, -liftA - 2);
    ctx.stroke();
    line(ctx, 16 + legSwing * 0.4, -liftB - 2, 26 + legSwing * 0.4, -liftB - 2);
    ctx.stroke();

    drawTurkeyFeathers(ctx, o.t, o.airborne ? 0.25 : 0);

    // Body.
    ctx.save();
    ctx.translate(0, bodyY);
    ctx.rotate(bodyTilt);
    ctx.fillStyle = C.turkeyBody;
    ellipse(ctx, 0, 0, 64, 47, 0);
    ctx.fill();
    ctx.fillStyle = C.turkeyBodyDark;
    ellipse(ctx, -14, 12, 46, 30, 0.2);
    ctx.fill();
    ctx.fillStyle = C.turkeyBreast;
    ellipse(ctx, 30, 8, 34, 34, 0);
    ctx.fill();

    // Wing: flaps hard when airborne, waves when proud, droops when dizzy.
    ctx.save();
    ctx.translate(2, -6);
    var wingRot = 0.25;
    if (o.airborne) wingRot = -0.5 + Math.sin(o.t * 34) * 0.65;
    else if (o.pose === "proud") wingRot = -1.9 + Math.sin(o.t * 2.4) * 0.25;
    else if (o.pose === "dizzy") wingRot = 0.9;
    ctx.rotate(wingRot);
    ctx.fillStyle = C.turkeyWing;
    ellipse(ctx, 20, 10, 34, 17, 0.5);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.2)";
    ctx.lineWidth = 2;
    line(ctx, -2, 2, 38, 18);
    ctx.stroke();
    ctx.restore();

    // Head on its neck, up front.
    var headX = 52 + duck * 14;
    var headY = -52 + duck * 16;
    ctx.strokeStyle = C.turkeyBody;
    ctx.lineWidth = 17;
    line(ctx, 30, -18, headX - 6, headY + 8);
    ctx.stroke();
    ctx.fillStyle = "#7fb3d5";
    circle(ctx, headX, headY, 25);
    ctx.fill();
    ctx.fillStyle = "#aed6f1";
    circle(ctx, headX + 4, headY - 4, 18);
    ctx.fill();
    // Snood: the little red rope over the beak.
    ctx.strokeStyle = C.wattle;
    ctx.lineWidth = 6;
    line(ctx, headX + 16, headY - 14, headX + 24, headY + 6);
    ctx.stroke();
    // Beak.
    ctx.fillStyle = C.beak;
    poly(ctx, [headX + 18, headY - 4, headX + 44, headY + 3, headX + 18, headY + 10]);
    ctx.fill();
    // Wattle under the beak.
    ctx.fillStyle = C.wattle;
    ellipse(ctx, headX + 16, headY + 16, 8, 13, 0.3);
    ctx.fill();
    // Eye: wide and panicky while chased, X when dizzy, calm when proud.
    if (o.pose === "dizzy") {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.5;
      line(ctx, headX - 2, headY - 12, headX + 10, headY);
      ctx.stroke();
      line(ctx, headX + 10, headY - 12, headX - 2, headY);
      ctx.stroke();
    } else {
      var blink = (o.t % 3.4) > 3.22 && o.pose !== "proud";
      ctx.fillStyle = "#ffffff";
      circle(ctx, headX + 6, headY - 8, o.pose === "proud" ? 7 : 9.5);
      ctx.fill();
      if (blink) {
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2.5;
        line(ctx, headX - 2, headY - 8, headX + 14, headY - 8);
        ctx.stroke();
      } else {
        ctx.fillStyle = C.ink;
        circle(ctx, headX + (o.pose === "proud" ? 8 : 3), headY - 8, 4.2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        circle(ctx, headX + 5, headY - 10, 1.6);
        ctx.fill();
      }
    }
    ctx.restore(); // body
    ctx.restore(); // turkey

    // Dizzy stars orbit the head.
    if (o.pose === "dizzy") {
      ctx.fillStyle = C.featherC;
      for (var s = 0; s < 3; s++) {
        var sa = o.t * 2.6 + s * (Math.PI * 2 / 3);
        star(ctx, o.x + 46 + Math.cos(sa) * 40, o.y - 148 + Math.sin(sa) * 13, 10);
        ctx.fill();
      }
    }
  }

  // ---- the farmer ----------------------------------------------------------
  // Origin: the feet. o.swing (0..1) drives the front arm's cleaver swing,
  // o.throwing raises that arm overhead, o.netDown poses him triumphant.

  function drawFarmer(ctx, o) {
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ellipse(ctx, o.x, GROUND_Y + 9, 58, 10, 0);
    ctx.fill();
    ctx.save();
    ctx.translate(o.x, o.y);
    var run = Math.sin(o.phase);
    ctx.strokeStyle = C.farmerOveralls;
    ctx.lineWidth = 17;
    ctx.lineCap = "round";
    line(ctx, -6, -104, -12 + run * 22, -4);
    ctx.stroke();
    line(ctx, 12, -104, 16 - run * 22, -4);
    ctx.stroke();
    // Boots.
    ctx.fillStyle = "#3e2723";
    rr(ctx, -26 + run * 22, -16, 30, 14, 5);
    ctx.fill();
    rr(ctx, 4 - run * 22, -16, 30, 14, 5);
    ctx.fill();
    // Torso: overalls over a red shirt.
    ctx.fillStyle = C.farmerShirt;
    rr(ctx, -36, -196, 76, 66, 14);
    ctx.fill();
    ctx.fillStyle = C.farmerOveralls;
    rr(ctx, -34, -168, 72, 76, 10);
    ctx.fill();
    rr(ctx, -30, -200, 15, 40, 6);
    ctx.fill();
    rr(ctx, 19, -200, 15, 40, 6);
    ctx.fill();
    ctx.fillStyle = C.featherC;
    circle(ctx, -22, -156, 4.5);
    ctx.fill();
    circle(ctx, 26, -156, 4.5);
    ctx.fill();
    // Back arm pumps as he runs.
    ctx.strokeStyle = C.farmerShirt;
    ctx.lineWidth = 15;
    line(ctx, -30, -182, -46 - run * 16, -128);
    ctx.stroke();
    ctx.strokeStyle = C.farmerSkin;
    line(ctx, -46 - run * 16, -128, -52 - run * 18, -112);
    ctx.stroke();
    // Front arm: holds the cleaver; swings, throws, or holds the net.
    ctx.save();
    ctx.translate(34, -184);
    var armRot;
    if (o.netDown) armRot = -0.5;
    else if (o.throwing) armRot = -2.4;
    else armRot = 0.7 + Math.sin(o.swing * Math.PI * 2) * 0.75;
    ctx.rotate(armRot);
    ctx.strokeStyle = C.farmerShirt;
    ctx.lineWidth = 15;
    line(ctx, 0, 0, 34, 26);
    ctx.stroke();
    ctx.strokeStyle = C.farmerSkin;
    line(ctx, 34, 26, 46, 36);
    ctx.stroke();
    if (!o.netDown) {
      // Cleaver in hand: wooden grip and a broad steel blade.
      ctx.save();
      ctx.translate(48, 38);
      ctx.rotate(0.5);
      ctx.fillStyle = C.woodDark;
      rr(ctx, -6, -26, 12, 30, 5);
      ctx.fill();
      ctx.fillStyle = C.steel;
      poly(ctx, [-4, 2, 44, 2, 48, 34, 30, 44, -4, 40]);
      ctx.fill();
      ctx.fillStyle = C.steelDark;
      circle(ctx, 8, 12, 4);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    // Head: sunburnt, determined, under a straw hat.
    ctx.fillStyle = C.farmerSkin;
    circle(ctx, 2, -228, 27);
    ctx.fill();
    ellipse(ctx, 30, -222, 8, 6, 0);
    ctx.fill();
    ctx.fillStyle = "#3e2723";
    circle(ctx, 12, -234, 4);
    ctx.fill();
    ctx.strokeStyle = "#3e2723";
    ctx.lineWidth = 4;
    line(ctx, 2, -246, 22, -242); // one stern eyebrow
    ctx.stroke();
    line(ctx, 8, -206, 26, -208); // a grim mouth
    ctx.stroke();
    ctx.fillStyle = C.farmerHat;
    ellipse(ctx, 0, -252, 46, 10, 0);
    ctx.fill();
    ellipse(ctx, 0, -262, 25, 16, 0);
    ctx.fill();
    ctx.fillStyle = C.featherA;
    rr(ctx, -25, -268, 50, 8, 4);
    ctx.fill();
    ctx.restore();
  }

  // The net, dropped over a caught turkey: a dome of rope mesh.
  function drawNet(ctx, x, y, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "rgba(121,85,72,0.9)";
    ctx.lineWidth = 4;
    var wob = Math.sin(t * 2) * 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 118, 118, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    line(ctx, -118, 0, 118, 0);
    ctx.stroke();
    for (var i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 30, 0, 20, 118 - Math.abs(i) * 16, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    for (var j = 1; j <= 3; j++) {
      var yy = -j * 34 + wob * (j % 2 === 0 ? 1 : -1) * 0.4;
      var half = Math.sqrt(Math.max(0, 118 * 118 - (j * 34) * (j * 34)));
      line(ctx, -half, yy, half, yy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- hazards ---------------------------------------------------------------

  // The oven: a steel range whose door drops open and breathes a jet of
  // flame to the left. o.flame is 0..1 (jet length), o.warn pulses the glow.
  function drawOven(ctx, o) {
    var x = o.x;
    var top = GROUND_Y - 176;
    ctx.save();
    // Body.
    ctx.fillStyle = C.ovenBody;
    rr(ctx, x, top, 188, 176, 12);
    ctx.fill();
    ctx.fillStyle = C.ovenDark;
    rr(ctx, x, top, 188, 30, 12);
    ctx.fill();
    // Chimney pipe and knobs.
    ctx.fillStyle = C.steelDark;
    rr(ctx, x + 138, top - 34, 26, 36, 6);
    ctx.fill();
    ctx.fillStyle = C.steel;
    for (var k = 0; k < 4; k++) { circle(ctx, x + 26 + k * 26, top + 15, 7); ctx.fill(); }
    // Door window with the fire inside.
    var glow = o.warn ? 0.55 + Math.sin(o.t * 18) * 0.3 : 0.35;
    ctx.fillStyle = "#1a1a1a";
    rr(ctx, x + 22, top + 48, 144, 96, 10);
    ctx.fill();
    ctx.fillStyle = "rgba(255," + Math.floor(110 + glow * 90) + ",30," + (0.45 + glow * 0.4) + ")";
    rr(ctx, x + 30, top + 56, 128, 80, 8);
    ctx.fill();
    ctx.fillStyle = C.flameInner;
    for (var f = 0; f < 4; f++) {
      var fx = x + 48 + f * 30;
      var fh = 26 + Math.sin(o.t * 22 + f * 2.1) * 9;
      poly(ctx, [fx - 10, top + 132, fx, top + 132 - fh, fx + 10, top + 132]);
      ctx.fill();
    }
    ctx.strokeStyle = C.steelDark;
    ctx.lineWidth = 5;
    rr(ctx, x + 22, top + 48, 144, 96, 10);
    ctx.stroke();
    line(ctx, x + 34, top + 42, x + 154, top + 42);
    ctx.stroke();
    // The open door, dropped below the window.
    ctx.fillStyle = C.ovenDark;
    rr(ctx, x + 18, GROUND_Y - 26, 152, 20, 8);
    ctx.fill();
    // Flame jet to the left while firing.
    if (o.flame > 0.02) {
      var len = o.flame * 265;
      var baseY = top + 96;
      var layers = [
        { col: "rgba(230,74,25,0.85)", h: 62 },
        { col: "rgba(255,143,0,0.9)", h: 42 },
        { col: "rgba(255,236,179,0.95)", h: 24 }
      ];
      for (var li = 0; li < layers.length; li++) {
        var L = layers[li];
        ctx.fillStyle = L.col;
        ctx.beginPath();
        ctx.moveTo(x + 8, baseY - L.h / 2);
        var segs = 6;
        for (var sIdx = 0; sIdx <= segs; sIdx++) {
          var px = x + 8 - (len * sIdx) / segs;
          var py = baseY - L.h / 2 + Math.sin(o.t * 30 + sIdx * 1.7 + li) * 6 + (L.h * sIdx) / (segs * 2);
          ctx.lineTo(px, py);
        }
        for (var s2 = segs; s2 >= 0; s2--) {
          var qx = x + 8 - (len * s2) / segs;
          var qy = baseY + L.h / 2 - Math.sin(o.t * 26 + s2 * 1.9 + li * 2) * 6 - (L.h * s2) / (segs * 2);
          ctx.lineTo(qx, qy);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // A carving knife shape, drawn pointing right from a handle at the origin.
  function knifeShape(ctx, scale) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = C.woodDark;
    rr(ctx, -34, -7, 36, 14, 6);
    ctx.fill();
    ctx.fillStyle = C.steel;
    poly(ctx, [2, -13, 58, -9, 74, 0, 58, 10, 2, 12]);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    poly(ctx, [6, -9, 52, -6, 62, -1, 6, 2]);
    ctx.fill();
    ctx.restore();
  }

  // A knife stuck blade-down in the dirt, wobbling faintly.
  function drawKnifeStuck(ctx, x, t) {
    ctx.save();
    ctx.translate(x, GROUND_Y);
    ctx.rotate(-0.5 + Math.sin(t * 2.2 + x) * 0.03);
    ctx.rotate(Math.PI / 2 + 0.5); // blade down into the ground
    knifeShape(ctx, 1.15);
    ctx.restore();
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ellipse(ctx, x, GROUND_Y + 8, 30, 7, 0);
    ctx.fill();
  }

  // A knife on a pivot arm over a chopping block, swinging like a pendulum.
  function drawKnifeSwing(ctx, o) {
    var pivotY = GROUND_Y - 235;
    ctx.save();
    // The block and post.
    ctx.fillStyle = C.woodDark;
    rr(ctx, o.x - 52, GROUND_Y - 54, 104, 54, 8);
    ctx.fill();
    ctx.fillStyle = C.wood;
    rr(ctx, o.x + 30, pivotY, 16, GROUND_Y - pivotY, 6);
    ctx.fill();
    rr(ctx, o.x - 66, pivotY - 12, 112, 16, 7);
    ctx.fill();
    // The swinging arm and knife.
    ctx.save();
    ctx.translate(o.x + 38, pivotY + 2);
    ctx.rotate(o.angle);
    ctx.strokeStyle = C.woodDark;
    ctx.lineWidth = 9;
    line(ctx, 0, 0, 0, 118);
    ctx.stroke();
    ctx.translate(0, 128);
    ctx.rotate(Math.PI / 2);
    knifeShape(ctx, 1.5);
    ctx.restore();
    ctx.fillStyle = C.steelDark;
    circle(ctx, o.x + 38, pivotY + 2, 9);
    ctx.fill();
    ctx.restore();
  }

  // A thrown knife in flight, with its shadow on the ground below.
  function drawKnifeThrown(ctx, o) {
    ctx.fillStyle = "rgba(0,0,0," + (0.1 + o.shadow * 0.16) + ")";
    ellipse(ctx, o.x, GROUND_Y + 8, 16 + o.shadow * 22, 5 + o.shadow * 3, 0);
    ctx.fill();
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot);
    knifeShape(ctx, 1.25);
    ctx.restore();
  }

  // A hay fork leaning in the dirt, prongs up.
  function drawHayFork(ctx, x) {
    ctx.save();
    ctx.translate(x, GROUND_Y);
    ctx.rotate(0.22);
    ctx.strokeStyle = C.wood;
    ctx.lineWidth = 11;
    line(ctx, 0, 0, -26, -168);
    ctx.stroke();
    ctx.strokeStyle = C.steelDark;
    ctx.lineWidth = 6;
    for (var i = -1; i <= 1; i++) {
      line(ctx, -26 + i * 13, -166, -30 + i * 15, -212);
      ctx.stroke();
    }
    line(ctx, -43, -168, -15, -168);
    ctx.stroke();
    ctx.restore();
  }

  // A galvanised bucket, waiting to trip a turkey.
  function drawBucket(ctx, x) {
    ctx.save();
    ctx.translate(x, GROUND_Y);
    ctx.fillStyle = C.steelDark;
    poly(ctx, [-32, -56, 32, -56, 24, 0, -24, 0]);
    ctx.fill();
    ctx.fillStyle = C.steel;
    poly(ctx, [-32, -56, 32, -56, 28, -30, -28, -30]);
    ctx.fill();
    ctx.strokeStyle = C.steelDark;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -56, 26, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // The farm cat: sits, crouches, and pounces. o.crouch is 0..1.
  function drawCat(ctx, o) {
    ctx.save();
    ctx.translate(o.x, o.y);
    var squash = 1 - o.crouch * 0.3;
    ctx.scale(1 + o.crouch * 0.15, squash);
    ctx.fillStyle = "#5d4037";
    ellipse(ctx, 0, -26, 46, 27, 0); // body
    ctx.fill();
    ctx.strokeStyle = "#5d4037";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-40, -30);
    ctx.quadraticCurveTo(-66, -52 - Math.sin(o.t * 3) * 5, -58, -76);
    ctx.stroke();
    ctx.fillStyle = "#5d4037";
    circle(ctx, 40, -52, 21); // head
    ctx.fill();
    poly(ctx, [24, -64, 30, -86, 40, -68]); // ears
    ctx.fill();
    poly(ctx, [42, -68, 52, -86, 57, -63]);
    ctx.fill();
    ctx.fillStyle = "#a1887f";
    circle(ctx, 44, -48, 10);
    ctx.fill();
    ctx.fillStyle = "#ffecb3";
    circle(ctx, 34, -56, 4.5); // eyes: amber slits, watching
    ctx.fill();
    circle(ctx, 50, -56, 4.5);
    ctx.fill();
    ctx.fillStyle = C.ink;
    ellipse(ctx, 34, -56, 1.8, 4, 0);
    ctx.fill();
    ellipse(ctx, 50, -56, 1.8, 4, 0);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 2;
    line(ctx, 52, -44, 74, -48);
    ctx.stroke();
    line(ctx, 52, -38, 72, -34);
    ctx.stroke();
    ctx.restore();
  }

  // The farmer's rolling pin, bowled along the ground at the turkey.
  function drawRollingPin(ctx, o) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot);
    ctx.fillStyle = C.wood;
    rr(ctx, -40, -13, 80, 26, 12);
    ctx.fill();
    ctx.fillStyle = C.woodDark;
    rr(ctx, -56, -6, 17, 12, 5);
    ctx.fill();
    rr(ctx, 39, -6, 17, 12, 5);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    rr(ctx, -34, -11, 60, 6, 3);
    ctx.fill();
    ctx.restore();
  }

  // ---- pickups ---------------------------------------------------------------

  function drawCorn(ctx, x, y, t) {
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 3 + x * 0.05) * 4);
    ctx.fillStyle = "#558b2f";
    poly(ctx, [-12, 16, -20, 30, -4, 26]); // husk leaves
    ctx.fill();
    poly(ctx, [12, 16, 20, 30, 4, 26]);
    ctx.fill();
    ctx.fillStyle = C.corn;
    rr(ctx, -13, -22, 26, 42, 12);
    ctx.fill();
    ctx.fillStyle = C.cornDark;
    for (var rI = 0; rI < 4; rI++) {
      for (var cI = 0; cI < 3; cI++) {
        circle(ctx, -7 + cI * 7, -14 + rI * 9, 2.1);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // A golden feather: a dash charge, gently spinning.
  function drawFeatherPickup(ctx, x, y, t) {
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 2.6 + x * 0.04) * 6);
    ctx.rotate(Math.sin(t * 2 + x) * 0.3);
    ctx.fillStyle = "rgba(255,217,77,0.25)";
    circle(ctx, 0, 0, 30 + Math.sin(t * 4) * 4);
    ctx.fill();
    drawFeatherBit(ctx, 0, 0, -0.6, "#ffd94d", 1.5);
    ctx.restore();
  }

  // One small feather, for pickups and particle bursts.
  function drawFeatherBit(ctx, x, y, rot, color, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.fillStyle = color;
    ellipse(ctx, 0, -12, 8, 16, 0);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.lineWidth = 2;
    line(ctx, 0, 6, 0, -26);
    ctx.stroke();
    ctx.restore();
  }

  // A pumpkin: on the ground it is a shield pickup; as a bubble it protects.
  function drawPumpkin(ctx, x, y, t) {
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 2.8 + x * 0.05) * 4);
    ctx.fillStyle = C.pumpkin;
    ellipse(ctx, 0, 0, 30, 25, 0);
    ctx.fill();
    ctx.strokeStyle = "#bf360c";
    ctx.lineWidth = 3;
    for (var i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 6, 0, Math.abs(i) * 6 + 4, 24, 0, -1.2, 1.2);
      ctx.stroke();
    }
    ctx.fillStyle = "#33691e";
    rr(ctx, -4, -34, 9, 12, 3);
    ctx.fill();
    ctx.restore();
  }

  function drawShieldBubble(ctx, x, y, t) {
    ctx.save();
    ctx.strokeStyle = "rgba(239,108,0," + (0.55 + Math.sin(t * 5) * 0.2) + ")";
    ctx.lineWidth = 5;
    circle(ctx, x, y, 104 + Math.sin(t * 3) * 4);
    ctx.stroke();
    ctx.fillStyle = "rgba(239,108,0,0.08)";
    ctx.fill();
    ctx.restore();
  }

  // A slice of pumpkin pie on a tin: an extra life, still steaming.
  function drawPie(ctx, x, y, t) {
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 2.4 + x * 0.05) * 4);
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 3;
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 12, -26);
      ctx.quadraticCurveTo(i * 12 + 6, -36, i * 12, -46 - Math.sin(t * 3 + i) * 3);
      ctx.stroke();
    }
    ctx.fillStyle = C.steel;
    ellipse(ctx, 0, 6, 32, 10, 0);
    ctx.fill();
    ctx.fillStyle = C.pie;
    poly(ctx, [-28, 2, 28, 2, 0, -20]);
    ctx.fill();
    ctx.fillStyle = "#a05a1d";
    poly(ctx, [-28, 2, 28, 2, 20, -3, -20, -3]);
    ctx.fill();
    ctx.fillStyle = "#fff8e1";
    circle(ctx, 0, -8, 7); // a dollop of cream
    ctx.fill();
    ctx.restore();
  }

  function drawHeart(ctx, x, y, s, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.bezierCurveTo(-16, -4, -10, -16, 0, -7);
    ctx.bezierCurveTo(10, -16, 16, -4, 0, 10);
    ctx.closePath();
    if (filled) {
      ctx.fillStyle = C.heartRed;
      ctx.fill();
    } else {
      // A lost life: a dark filled heart with a dark outline, so the row
      // reads as one row of hearts on any background.
      ctx.fillStyle = "#455a64";
      ctx.fill();
    }
    ctx.strokeStyle = filled ? "#b71c1c" : "#263238";
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }

  // ---- scenery -----------------------------------------------------------------

  function drawGate(ctx, x, t) {
    ctx.save();
    ctx.translate(x, GROUND_Y);
    // Sunburst behind the opening.
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = "#fff59d";
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 + Math.sin(t * 0.7) * 0.05;
      poly(ctx, [0, -300, Math.cos(a - 0.16) * 420, -300 + Math.sin(a - 0.16) * 420, Math.cos(a + 0.16) * 420, -300 + Math.sin(a + 0.16) * 420]);
      ctx.fill();
    }
    ctx.restore();
    // Posts and crossbar.
    ctx.fillStyle = C.woodDark;
    rr(ctx, -120, -330, 26, 330, 8);
    ctx.fill();
    rr(ctx, 96, -330, 26, 330, 8);
    ctx.fill();
    rr(ctx, -140, -352, 282, 30, 10);
    ctx.fill();
    // Open doors, swung outward.
    ctx.fillStyle = C.wood;
    ctx.save();
    ctx.translate(-108, -300);
    ctx.rotate(0.85);
    rr(ctx, -8, 0, 16, 290, 6);
    ctx.fill();
    rr(ctx, -52, 30, 10, 230, 5);
    ctx.fill();
    rr(ctx, 36, 30, 10, 230, 5);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(108, -300);
    ctx.rotate(-0.85);
    rr(ctx, -8, 0, 16, 290, 6);
    ctx.fill();
    rr(ctx, -52, 30, 10, 230, 5);
    ctx.fill();
    rr(ctx, 36, 30, 10, 230, 5);
    ctx.fill();
    ctx.restore();
    // Bunting across the top.
    var cols = [C.featherA, C.featherB, C.featherC, "#4caf50", "#42a5f5"];
    for (var b = 0; b < 7; b++) {
      var bx = -120 + b * 40;
      ctx.fillStyle = cols[b % cols.length];
      poly(ctx, [bx, -318 + Math.sin(b * 1.4) * 5, bx + 36, -318 + Math.sin((b + 1) * 1.4) * 5, bx + 18, -288 + Math.sin(b * 1.4 + 0.7) * 5]);
      ctx.fill();
    }
    // The sign.
    ctx.fillStyle = C.paper;
    rr(ctx, -86, -404, 172, 44, 8);
    ctx.fill();
    ctx.strokeStyle = C.woodDark;
    ctx.lineWidth = 4;
    rr(ctx, -86, -404, 172, 44, 8);
    ctx.stroke();
    ctx.fillStyle = "#2e7d32";
    ctx.font = "900 27px 'Trebuchet MS', Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("FREEDOM!", 0, -381);
    ctx.restore();
  }

  function clouds(ctx, scroll, t, col) {
    ctx.fillStyle = col;
    var off = (scroll * 0.08) % 700;
    for (var i = 0; i < 4; i++) {
      var cx = i * 700 - off + 180 + Math.sin(t * 0.3 + i) * 8;
      var cy = 90 + (i % 3) * 55;
      ellipse(ctx, cx, cy, 90, 26, 0);
      ctx.fill();
      ellipse(ctx, cx + 50, cy + 8, 64, 20, 0);
      ctx.fill();
      ellipse(ctx, cx - 56, cy + 9, 56, 17, 0);
      ctx.fill();
    }
  }

  function groundBase(ctx, stage, scroll) {
    ctx.fillStyle = stage.ground;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = stage.groundDark;
    ctx.fillRect(0, GROUND_Y, W, 10);
    // Speckles racing past at full scroll speed sell the motion.
    var off = scroll % 130;
    ctx.fillStyle = "rgba(0,0,0,0.13)";
    for (var x = -off; x < W; x += 130) {
      ellipse(ctx, x + 40, GROUND_Y + 52, 26, 6, 0);
      ctx.fill();
      ellipse(ctx, x + 95, GROUND_Y + 112, 18, 5, 0);
      ctx.fill();
    }
  }

  function farmyardLayers(ctx, stage, scroll, t) {
    // Sun with a slow halo.
    ctx.fillStyle = stage.sun;
    circle(ctx, 1690, 128, 62);
    ctx.fill();
    ctx.fillStyle = "rgba(255,217,77,0.25)";
    circle(ctx, 1690, 128, 92 + Math.sin(t * 1.4) * 6);
    ctx.fill();
    clouds(ctx, scroll, t, "rgba(255,255,255,0.9)");
    // Far hills.
    ctx.fillStyle = stage.far;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (var x = 0; x <= W; x += 240) {
      ctx.quadraticCurveTo(x + 120, GROUND_Y - 190 - Math.sin((x + scroll * 0.15) * 0.004) * 30, x + 240, GROUND_Y);
    }
    ctx.lineTo(W, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    // Mid: a cornfield — rows of stalks.
    ctx.strokeStyle = stage.mid;
    ctx.lineWidth = 7;
    var off = (scroll * 0.45) % 74;
    for (var cx = -off; cx < W + 74; cx += 74) {
      var sway = Math.sin(t * 1.6 + cx * 0.05) * 5;
      line(ctx, cx, GROUND_Y, cx + sway, GROUND_Y - 150);
      ctx.stroke();
      ctx.fillStyle = C.corn;
      ellipse(ctx, cx + sway, GROUND_Y - 108, 9, 17, sway * 0.02);
      ctx.fill();
      ctx.strokeStyle = stage.mid;
    }
    // Near: the fence the turkey has already burst through once.
    ctx.fillStyle = C.wood;
    var foff = (scroll * 0.75) % 230;
    for (var fx = -foff; fx < W + 230; fx += 230) {
      rr(ctx, fx, GROUND_Y - 96, 14, 96, 4);
      ctx.fill();
    }
    ctx.fillRect(0, GROUND_Y - 82, W, 10);
    ctx.fillRect(0, GROUND_Y - 40, W, 10);
    groundBase(ctx, stage, scroll);
  }

  function barnLayers(ctx, stage, scroll, t) {
    // Lamplit gloom: a bright doorway far behind, beams above.
    ctx.fillStyle = "rgba(255,179,92,0.2)";
    poly(ctx, [1420, 180, 1620, 180, 1760, GROUND_Y, 1300, GROUND_Y]);
    ctx.fill();
    ctx.fillStyle = "#3e2723";
    rr(ctx, 1420, 180, 200, 420, 8);
    ctx.fill();
    ctx.fillStyle = "rgba(255,213,128,0.85)";
    rr(ctx, 1436, 196, 168, 388, 6);
    ctx.fill();
    // Far wall planks.
    ctx.strokeStyle = "rgba(0,0,0,0.16)";
    ctx.lineWidth = 3;
    var off = (scroll * 0.3) % 150;
    for (var x = -off; x < W; x += 150) { line(ctx, x, 120, x, GROUND_Y); ctx.stroke(); }
    // Mid: posts and the great crossbeam.
    ctx.fillStyle = stage.mid;
    var poff = (scroll * 0.55) % 460;
    for (var px = -poff; px < W + 460; px += 460) rr(ctx, px, 130, 34, GROUND_Y - 130, 6), ctx.fill();
    ctx.fillRect(0, 118, W, 30);
    // Hay bales resting between posts.
    ctx.fillStyle = "#d7a94f";
    var hoff = (scroll * 0.55) % 460;
    for (var hx = -hoff + 190; hx < W + 460; hx += 460) {
      rr(ctx, hx, GROUND_Y - 74, 130, 74, 16);
      ctx.fill();
      ctx.strokeStyle = "#b78c2e";
      ctx.lineWidth = 4;
      line(ctx, hx + 26, GROUND_Y - 74, hx + 26, GROUND_Y);
      ctx.stroke();
      line(ctx, hx + 92, GROUND_Y - 74, hx + 92, GROUND_Y);
      ctx.stroke();
    }
    // Hanging lanterns swinging gently.
    var loff = (scroll * 0.55) % 460;
    for (var lx = -loff + 320; lx < W + 460; lx += 460) {
      var sw = Math.sin(t * 1.8 + lx) * 8;
      ctx.strokeStyle = "#2d1a0e";
      ctx.lineWidth = 4;
      line(ctx, lx, 148, lx + sw, 208);
      ctx.stroke();
      ctx.fillStyle = "#ffb35c";
      circle(ctx, lx + sw, 222, 13 + Math.sin(t * 7 + lx) * 2);
      ctx.fill();
    }
    groundBase(ctx, stage, scroll);
    // Plank seams on the floor.
    ctx.strokeStyle = "rgba(0,0,0,0.2)";
    ctx.lineWidth = 3;
    var goff = scroll % 190;
    for (var gx = -goff; gx < W; gx += 190) { line(ctx, gx, GROUND_Y + 14, gx - 30, H); ctx.stroke(); }
  }

  function kitchenLayers(ctx, stage, scroll, t) {
    // Tiled wall.
    ctx.strokeStyle = "rgba(120,144,156,0.35)";
    ctx.lineWidth = 2;
    var tx0 = -((scroll * 0.25) % 92);
    for (var tx = tx0; tx < W; tx += 92) { line(ctx, tx, 0, tx, 620); ctx.stroke(); }
    for (var ty = 0; ty < 620; ty += 92) { line(ctx, 0, ty, W, ty); ctx.stroke(); }
    // A window with daylight, scrolling slowly.
    var woff = (scroll * 0.25) % 900;
    for (var wx = -woff + 240; wx < W + 900; wx += 900) {
      ctx.fillStyle = "#b3e5fc";
      rr(ctx, wx, 90, 230, 250, 10);
      ctx.fill();
      ctx.strokeStyle = "#78909c";
      ctx.lineWidth = 8;
      rr(ctx, wx, 90, 230, 250, 10);
      ctx.stroke();
      line(ctx, wx + 115, 90, wx + 115, 340);
      ctx.stroke();
      line(ctx, wx, 215, wx + 230, 215);
      ctx.stroke();
    }
    // Cabinets along the top.
    ctx.fillStyle = stage.mid;
    var coff = (scroll * 0.45) % 340;
    for (var cx2 = -coff; cx2 < W + 340; cx2 += 340) {
      rr(ctx, cx2, 24, 300, 120, 8);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      rr(ctx, cx2 + 18, 42, 120, 84, 6);
      ctx.fill();
      rr(ctx, cx2 + 162, 42, 120, 84, 6);
      ctx.fill();
      ctx.fillStyle = stage.mid;
    }
    // Mid: the counter line with stove silhouettes and hanging pans.
    ctx.fillStyle = "#6d4c41";
    ctx.fillRect(0, 560, W, 22);
    var poff2 = (scroll * 0.65) % 520;
    ctx.fillStyle = "#4e342e";
    for (var px2 = -poff2; px2 < W + 520; px2 += 520) {
      rr(ctx, px2 + 60, 452, 190, 110, 10);
      ctx.fill();
      ctx.fillStyle = "rgba(255,110,40," + (0.35 + Math.sin(t * 9 + px2) * 0.12) + ")";
      ellipse(ctx, px2 + 118, 486, 30, 12, 0);
      ctx.fill();
      ellipse(ctx, px2 + 190, 486, 24, 10, 0);
      ctx.fill();
      ctx.fillStyle = "#4e342e";
    }
    var uoff = (scroll * 0.65) % 260;
    ctx.strokeStyle = "#37474f";
    ctx.lineWidth = 5;
    for (var ux = -uoff + 130; ux < W + 260; ux += 260) {
      line(ctx, ux, 150, ux, 196);
      ctx.stroke();
      ctx.fillStyle = "#546e7a";
      circle(ctx, ux, 216, 21);
      ctx.fill();
    }
    groundBase(ctx, stage, scroll);
    // Chequered floor tiles at full speed.
    var side = 96;
    var goff2 = scroll % (side * 2);
    for (var gy = 0; gy < 2; gy++) {
      for (var gx2 = -2; gx2 < W / side + 2; gx2++) {
        if ((gx2 + gy) % 2 === 0) {
          ctx.fillStyle = "rgba(255,255,255,0.14)";
          ctx.fillRect(gx2 * side - goff2, GROUND_Y + 12 + gy * side, side, side);
        }
      }
    }
  }

  function freedomLayers(ctx, stage, scroll, t) {
    ctx.fillStyle = stage.sun;
    circle(ctx, 960, 210, 84);
    ctx.fill();
    ctx.fillStyle = "rgba(255,224,130,0.3)";
    circle(ctx, 960, 210, 128 + Math.sin(t * 1.2) * 8);
    ctx.fill();
    clouds(ctx, scroll, t, "rgba(255,255,255,0.95)");
    ctx.fillStyle = stage.far;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (var x = 0; x <= W; x += 260) {
      ctx.quadraticCurveTo(x + 130, GROUND_Y - 150 - Math.sin((x + scroll * 0.12) * 0.005) * 24, x + 260, GROUND_Y);
    }
    ctx.lineTo(W, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    // Wildflowers dotted through the mid grass.
    var foff = (scroll * 0.6) % 170;
    var fcols = ["#ef5350", "#ffee58", "#ab47bc", "#ffffff"];
    for (var fx = -foff; fx < W + 170; fx += 170) {
      for (var d = 0; d < 3; d++) {
        ctx.fillStyle = fcols[(fx / 170 + d) % 4 < 0 ? 0 : Math.abs(Math.floor(fx / 170) + d) % 4];
        circle(ctx, fx + 30 + d * 48, GROUND_Y - 8 - (d % 2) * 10, 6);
        ctx.fill();
      }
    }
    groundBase(ctx, stage, scroll);
    // Grass tufts at full speed.
    ctx.strokeStyle = stage.groundDark;
    ctx.lineWidth = 4;
    var goff3 = scroll % 120;
    for (var gx3 = -goff3; gx3 < W; gx3 += 120) {
      line(ctx, gx3, GROUND_Y + 26, gx3 - 7, GROUND_Y + 6);
      ctx.stroke();
      line(ctx, gx3 + 10, GROUND_Y + 26, gx3 + 12, GROUND_Y + 4);
      ctx.stroke();
    }
  }

  // The full backdrop for a stage: sky, then that stage's layers, then floor.
  function drawBackground(ctx, stage, scroll, t) {
    var grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    grad.addColorStop(0, stage.skyTop);
    grad.addColorStop(1, stage.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    if (stage.id === "farmyard") farmyardLayers(ctx, stage, scroll, t);
    else if (stage.id === "barn") barnLayers(ctx, stage, scroll, t);
    else if (stage.id === "kitchen") kitchenLayers(ctx, stage, scroll, t);
    else freedomLayers(ctx, stage, scroll, t);
  }

  G.Art = {
    rr: rr,
    ellipse: ellipse,
    circle: circle,
    poly: poly,
    line: line,
    star: star,
    drawTurkey: drawTurkey,
    drawFarmer: drawFarmer,
    drawNet: drawNet,
    drawOven: drawOven,
    drawKnifeStuck: drawKnifeStuck,
    drawKnifeSwing: drawKnifeSwing,
    drawKnifeThrown: drawKnifeThrown,
    drawHayFork: drawHayFork,
    drawBucket: drawBucket,
    drawCat: drawCat,
    drawRollingPin: drawRollingPin,
    drawCorn: drawCorn,
    drawFeatherPickup: drawFeatherPickup,
    drawFeatherBit: drawFeatherBit,
    drawPumpkin: drawPumpkin,
    drawShieldBubble: drawShieldBubble,
    drawPie: drawPie,
    drawHeart: drawHeart,
    drawGate: drawGate,
    drawBackground: drawBackground
  };
})(window.GGE = window.GGE || {});
