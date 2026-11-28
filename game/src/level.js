// level.js — the course: which stage a distance belongs to, the seeded
// spawner that lays obstacle patterns and pickup trails ahead of the
// turkey, the difficulty curve, and the stage banners. Patterns are
// single challenges separated by honest gaps, so every layout is fair.
(function (G) {
  "use strict";

  var Config = G.Config;
  var Entities = G.Entities;

  function stageIndexAt(distance) {
    var stages = Config.STAGES;
    for (var i = 0; i < stages.length; i++) {
      if (distance < stages[i].until) return i;
    }
    return stages.length - 1;
  }

  function stageAt(distance) { return Config.STAGES[stageIndexAt(distance)]; }

  // 0 at the farm gate, 1 at the freedom gate: drives speed and density.
  function difficultyAt(distance) {
    var d = distance / Config.COURSE_LENGTH;
    return d < 0 ? 0 : d > 1 ? 1 : d;
  }

  function createSpawner(rng) {
    // A kind stretch of farm before trouble, and a flag so every runner is
    // offered a feather (a dash charge) early enough to learn the dash.
    return { nextX: 1500, rng: rng, featherGiven: false };
  }

  // ---- patterns: each returns {width, place(x)} ----------------------------

  function obstaclePattern(kind) {
    return {
      width: 120,
      place: function (game, x) { game.obstacles.push(Entities.makeObstacle(kind, x, game.rng)); }
    };
  }

  function cornLinePattern(count, height) {
    return {
      width: count * 62,
      place: function (game, x) {
        for (var i = 0; i < count; i++) game.pickups.push(Entities.makePickup("corn", x + i * 62, height));
      }
    };
  }

  function cornArcPattern() {
    var heights = [64, 118, 158, 118, 64];
    return {
      width: heights.length * 62,
      place: function (game, x) {
        for (var i = 0; i < heights.length; i++) game.pickups.push(Entities.makePickup("corn", x + i * 62, heights[i]));
      }
    };
  }

  function pickupPattern(kind, height) {
    return {
      width: 60,
      place: function (game, x) { game.pickups.push(Entities.makePickup(kind, x, height)); }
    };
  }

  function mixedPattern(first, second, gap) {
    return {
      width: first.width + gap + second.width,
      place: function (game, x) {
        first.place(game, x);
        second.place(game, x + first.width + gap);
      }
    };
  }

  // Weighted pattern tables per stage: the kitchen is where the cutlery lives.
  var TABLES = {
    farmyard: [
      ["bucket", 3], ["hayfork", 3], ["knifeStuck", 2.2], ["cat", 1.3],
      ["cornArc", 3.2], ["cornLine", 2.2], ["feather", 0.8], ["pumpkin", 0.5]
    ],
    barn: [
      ["bucket", 2.2], ["hayfork", 2.4], ["knifeStuck", 2], ["knifeSwing", 2.2],
      ["cat", 1.4], ["oven", 0.9], ["cornArc", 3], ["cornLine", 2], ["feather", 0.9], ["pumpkin", 0.7]
    ],
    kitchen: [
      ["oven", 3.2], ["knifeThrown", 2.6], ["knifeSwing", 2.4], ["knifeStuck", 2],
      ["bucket", 1.6], ["cat", 1], ["cornArc", 2.6], ["cornLine", 1.8],
      ["feather", 1], ["pumpkin", 0.8], ["pie", 0.55]
    ],
    freedom: [
      ["cornArc", 3.4], ["cornLine", 3], ["feather", 1.2], ["bucket", 0.7], ["pumpkin", 0.5]
    ]
  };

  function buildPattern(name, rng) {
    switch (name) {
      case "cornArc": return cornArcPattern();
      case "cornLine": return cornLinePattern(rng.int(3, 5), rng.pick([64, 64, 120]));
      case "feather": return pickupPattern("feather", rng.pick([80, 150]));
      case "pumpkin": return pickupPattern("pumpkin", 44);
      case "pie": return pickupPattern("pie", 46);
      case "oven":
        // An oven followed by breathing room, sometimes with corn over the top.
        if (rng.chance(0.45)) return mixedPattern(obstaclePattern("oven"), cornArcPattern(), 330);
        return obstaclePattern("oven");
      default: return obstaclePattern(name);
    }
  }

  function pickPatternName(table, rng) {
    var total = 0;
    for (var i = 0; i < table.length; i++) total += table[i][1];
    var roll = rng.next() * total;
    for (var j = 0; j < table.length; j++) {
      roll -= table[j][1];
      if (roll <= 0) return table[j][0];
    }
    return table[table.length - 1][0];
  }

  // Lays patterns ahead of the turkey until the lookahead is full.
  function updateSpawner(sp, game) {
    var ahead = game.distance + 2500;
    while (sp.nextX < ahead && sp.nextX < Config.COURSE_LENGTH - 500) {
      var stage = stageAt(sp.nextX);
      var pattern;
      if (!sp.featherGiven && sp.nextX > 2600) {
        pattern = pickupPattern("feather", 120); // the guaranteed first dash charge
        sp.featherGiven = true;
      } else {
        pattern = buildPattern(pickPatternName(TABLES[stage.id], sp.rng), sp.rng);
      }
      pattern.place(game, sp.nextX);
      var gap = 600 - game.difficulty * 235 + sp.rng.range(0, 250);
      if (stage.id === "freedom") gap += 260; // a breather before the gate
      sp.nextX += pattern.width + Math.max(330, gap);
    }
  }

  // Watches for stage changes and raises the banner for the new stage.
  function checkStage(game) {
    var idx = stageIndexAt(game.distance);
    if (idx !== game.stageIdx) {
      game.stageIdx = idx;
      game.banner = { text: Config.STAGES[idx].name, t: 0 };
      if (idx === Config.STAGES.length - 1) G.Audio.powerup();
    }
  }

  G.Level = {
    stageAt: stageAt,
    stageIndexAt: stageIndexAt,
    difficultyAt: difficultyAt,
    createSpawner: createSpawner,
    updateSpawner: updateSpawner,
    checkStage: checkStage
  };
})(window.GGE = window.GGE || {});
