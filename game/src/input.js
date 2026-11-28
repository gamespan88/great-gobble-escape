// input.js — keyboard and mouse state for the engine. Keys are tracked by
// KeyboardEvent.code; "pressed" means the key went down since the last
// simulation step (the engine clears the queues after each step). The mouse is kept
// in design coordinates: main.js installs the converter that maps client
// pixels through the canvas letterbox.
(function (G) {
  "use strict";

  var GAME_CODES = [
    "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
    "KeyW", "KeyA", "KeyS", "KeyD", "KeyX", "ShiftLeft", "ShiftRight"
  ];

  var Input = {
    down: {}, // code -> true while held
    pressedQueue: {}, // code -> true when it went down since endFrame()
    mouse: { x: 0, y: 0, down: false, inside: false },
    clicks: [], // design-space points clicked since endFrame()
    anyPressed: false, // any key at all went down since endFrame()
    toDesign: null, // function(clientX, clientY) -> {x, y}, set by main.js
    onFirstGesture: null, // called once per gesture; main.js wakes the audio

    init: function (canvas) {
      window.addEventListener("keydown", function (e) {
        if (GAME_CODES.indexOf(e.code) >= 0) e.preventDefault();
        if (!e.repeat) {
          Input.down[e.code] = true;
          Input.pressedQueue[e.code] = true;
          Input.anyPressed = true;
          if (Input.onFirstGesture) Input.onFirstGesture();
        }
      });
      window.addEventListener("keyup", function (e) {
        Input.down[e.code] = false;
      });
      window.addEventListener("blur", function () {
        Input.down = {};
        Input.mouse.down = false;
      });
      canvas.addEventListener("pointermove", function (e) {
        var p = Input.convert(e);
        if (p) { Input.mouse.x = p.x; Input.mouse.y = p.y; Input.mouse.inside = true; }
      });
      canvas.addEventListener("pointerdown", function (e) {
        var p = Input.convert(e);
        if (p) {
          Input.mouse.x = p.x; Input.mouse.y = p.y; Input.mouse.inside = true;
          Input.mouse.down = true;
          Input.clicks.push({ x: p.x, y: p.y });
          if (Input.onFirstGesture) Input.onFirstGesture();
        }
      });
      window.addEventListener("pointerup", function () { Input.mouse.down = false; });
      canvas.addEventListener("pointerleave", function () { Input.mouse.inside = false; });
    },

    convert: function (e) {
      if (!Input.toDesign) return null;
      return Input.toDesign(e.clientX, e.clientY);
    },

    isDown: function (code) { return !!Input.down[code]; },
    wasPressed: function (code) { return !!Input.pressedQueue[code]; },

    // The jump family: Space, W or ArrowUp.
    jumpDown: function () { return Input.isDown("Space") || Input.isDown("KeyW") || Input.isDown("ArrowUp"); },
    jumpPressed: function () { return Input.wasPressed("Space") || Input.wasPressed("KeyW") || Input.wasPressed("ArrowUp"); },
    duckDown: function () { return Input.isDown("KeyS") || Input.isDown("ArrowDown"); },
    dashPressed: function () {
      return Input.wasPressed("ShiftLeft") || Input.wasPressed("ShiftRight") || Input.wasPressed("KeyX");
    },
    confirmPressed: function () {
      return Input.wasPressed("Enter") || Input.wasPressed("Space") || Input.wasPressed("KeyR");
    },

    // True when a click queued this frame lands inside rect {x, y, w, h}.
    clickIn: function (rect) {
      for (var i = 0; i < Input.clicks.length; i++) {
        var c = Input.clicks[i];
        if (c.x >= rect.x && c.x <= rect.x + rect.w && c.y >= rect.y && c.y <= rect.y + rect.h) return true;
      }
      return false;
    },
    hover: function (rect) {
      var m = Input.mouse;
      return m.inside && m.x >= rect.x && m.x <= rect.x + rect.w && m.y >= rect.y && m.y <= rect.y + rect.h;
    },

    // Called by the engine after each simulation step, so every press and
    // click is consumed by exactly one step.
    endFrame: function () {
      Input.pressedQueue = {};
      Input.clicks = [];
      Input.anyPressed = false;
    }
  };

  G.Input = Input;
})(window.GGE = window.GGE || {});
