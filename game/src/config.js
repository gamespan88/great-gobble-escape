// config.js — tuning constants for THE GREAT GOBBLE ESCAPE: the design
// space, the course and its four stages, the physics, and the palette the
// art module paints with. Everything else reads numbers from here.
(function (G) {
  "use strict";

  var Config = {
    // The game is designed on a 1920x1080 stage and scaled to fit the window.
    DESIGN_W: 1920,
    DESIGN_H: 1080,
    GROUND_Y: 916, // the y of the ground line the turkey runs on

    // Physics (pixels, seconds).
    GRAVITY: 2650,
    JUMP_VEL: -1100, // first jump: apex ~228px, clears the oven
    FLAP_VEL: -880, // the flap (double jump) is a little weaker
    DUCK_FAST_FALL: 2400, // extra downward pull while ducking mid-air
    DASH_TIME: 0.45, // seconds of dash burst
    DASH_SPEED_MULT: 1.75,
    STUMBLE_INVULN: 1.4, // seconds of mercy after a hit

    // The course: ~75 seconds of running at the speeds below.
    COURSE_LENGTH: 30000,
    PX_PER_METER: 12,
    BASE_SPEED: 305,
    MAX_SPEED: 545,
    SPEED_RAMP: 0.096, // extra px/s of scroll speed per metre run (305 -> 545 over the course)
    PLAYER_X: 470, // the turkey's fixed screen x; the world scrolls past

    // The farmer.
    FARMER_START_GAP: 400, // px behind the turkey at the gun
    FARMER_CATCH_GAP: 50, // at or under this, his net comes down
    FARMER_MAX_GAP: 500, // capped so he never fully leaves the frame
    FARMER_PRESSURE: 5.5, // px/s he always gains
    FARMER_RECOVER: 30, // px/s he loses while the turkey runs clean
    CLEAN_STREAK_TO_RECOVER: 1.6, // clean seconds before he starts losing ground
    STUMBLE_GAP_LOSS: 235, // px he gains when the turkey trips

    // Scoring.
    CORN_POINTS: 20,
    COMBO_STEP: 0.25, // each combo step adds 25% to a corn kernel's value
    COMBO_MAX_STEPS: 12,
    COMBO_WINDOW: 4.0, // seconds to keep a combo alive

    // The GOBBLE meter: pickups fill it, a full meter bursts.
    GOBBLE_CORN: 20, // meter per corn kernel
    GOBBLE_PUMPKIN: 40, // meter per pumpkin
    GOBBLE_FEATHER: 34, // meter per golden feather
    GOBBLE_BURST_TIME: 3.0, // seconds of burst once the meter fills
    GOBBLE_SPEED_MULT: 1.22, // scroll speed while bursting

    // Near misses: threading past a hazard without touching it pays out.
    NEAR_MISS_POINTS: 25, // score for one clean pass inside the range
    NEAR_MISS_GOBBLE: 6, // GOBBLE meter for the same pass
    NEAR_MISS_RANGE: 46, // px from the turkey's hitbox edge that still counts

    START_LIVES: 3,
    MAX_LIVES: 5,
    START_DASH: 1,
    MAX_DASH: 3
  };

  // The four stages, in order, each ending at a course distance in px.
  // sky/ground/far/mid are the parallax palette art.js paints per stage.
  Config.STAGES = [
    {
      id: "farmyard", name: "FARMYARD", until: 9000,
      skyTop: "#7ec8f7", skyBottom: "#dff3ff", sun: "#ffd94d",
      far: "#9ed08a", mid: "#6fb45e", ground: "#8a5a2b", groundDark: "#74491f",
      accent: "#e8a13a"
    },
    {
      id: "barn", name: "THE BARN", until: 18000,
      skyTop: "#5a3421", skyBottom: "#8a5a33", sun: "#ffb35c",
      far: "#6e4525", mid: "#7d4f27", ground: "#9c6b30", groundDark: "#7d5525",
      accent: "#d94f30"
    },
    {
      id: "kitchen", name: "THE KITCHEN", until: 27000,
      skyTop: "#cfd8dc", skyBottom: "#f5efe2", sun: "#fff3b0",
      far: "#b0bec5", mid: "#90a4ae", ground: "#a1887f", groundDark: "#8d6e63",
      accent: "#c62828"
    },
    {
      id: "freedom", name: "FREEDOM GATE", until: 30000,
      skyTop: "#6ec6ff", skyBottom: "#e8fbff", sun: "#ffe082",
      far: "#a5d6a7", mid: "#81c784", ground: "#7cb342", groundDark: "#689f38",
      accent: "#2e7d32"
    }
  ];

  // Shared colours for the cast and props.
  Config.COLORS = {
    turkeyBody: "#8d5a2b",
    turkeyBodyDark: "#6f431d",
    turkeyBreast: "#d9a05b",
    turkeyWing: "#74491f",
    featherA: "#c0392b",
    featherB: "#e67e22",
    featherC: "#f1c40f",
    beak: "#f39c12",
    wattle: "#d32f2f",
    farmerSkin: "#f2c094",
    farmerShirt: "#c62828",
    farmerOveralls: "#2e5f8a",
    farmerHat: "#e8c96a",
    ovenBody: "#455a64",
    ovenDark: "#263238",
    flameOuter: "#e64a19",
    flameInner: "#ffb300",
    steel: "#cfd8dc",
    steelDark: "#78909c",
    wood: "#8a5a2b",
    woodDark: "#6f431d",
    corn: "#ffd94d",
    cornDark: "#e8a13a",
    pumpkin: "#ef6c00",
    pie: "#c97b2d",
    ink: "#263238",
    paper: "#fff8e1",
    heartRed: "#e53935"
  };

  G.Config = Config;
})(window.GGE = window.GGE || {});
