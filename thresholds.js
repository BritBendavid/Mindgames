function createLimits(level, redraw) {
  const $ = id => document.getElementById(id);

  const palette = [
    "#8bd8b5",
    "#b8dbff",
    "#ffe098",
    "#f6b5b5",
    "#d5c4ff"
  ];

  const table = "multiplication_limits";

  let limits = [];
  let user;
  let digits;

  let revision = 0;
  let dirty = false;
  let busy = false;

  const form = $("limits");

  // Create the threshold editor.

  form.innerHTML = `
    <fieldset
      id="settings"
      style="border:0;padding:0;min-width:0;margin:0"
    >

      <legend>Time limits and colors</legend>

      <div id="entries"></div>

      <div class="row">

        <button type="button" id="addLimit">
          + Add limit
        </button>

        <button type="submit" class="primary">
          Save limits
        </button>

      </div>

    </fieldset>

    <p id="notice" role="status"></p>

    <button type="button" id="reloadLimits" hidden>
      Reload limits
    </button>
  `;

  const fields = $("settings");

  fields.disabled = true;

  // Validate and sort saved thresholds.

  function normalize(list) {
    if (!Array.isArray(list)) {
      throw Error("Invalid limit list.");
    }

    const result = list.map((item, index) => {
      const seconds = typeof item === "number"
        ? item
        : item.seconds;

      const color =
        item.color ?? palette[index % palette.length];

      if (
        !(seconds > 0) ||
        !Number.isFinite(seconds) ||
        !Number.isFinite(seconds * 1000) ||
        !/^#[0-9a-f]{6}$/i.test(color)
      ) {
        throw Error(
          "Use positive seconds and a valid color."
        );
      }

      return {
        seconds,
        color
      };
    });

    result.sort((a, b) => a.seconds - b.seconds);

    const unique = new Set(
      result.map(item => item.seconds)
    );

    if (unique.size !== result.length) {
      throw Error("Use each time limit only once.");
    }

    return result;
  }

  // Create a threshold and color input.

  function edit(item) {
    const line = document.createElement("div");

    line.className = "row limit-line";

    line.innerHTML = `
      <label>
        Under

        <input
          type="number"
          inputmode="decimal"
          min="0"
          step="any"
          required
        >

        s
      </label>

      <input
        type="color"
        aria-label="Threshold color"
      >

      <button type="button">
        Remove
      </button>
    `;

    line.querySelector(
      'input[type="number"]'
    ).value = item.seconds;

    line.querySelector(
      'input[type="color"]'
    ).value = item.color;

    line.querySelector("button").onclick = () => {
      line.remove();

      changed();
    };

    $("entries").append(line);
  }

  function changed() {
    dirty = true;

    $("notice").textContent = "Unsaved changes";
  }

  form.oninput = changed;

  // Add a new threshold.

  $("addLimit").onclick = () => {
    const index = $("entries").children.length;

    edit({
      seconds: "",
      color: palette[index % palette.length]
    });

    changed();

    $("entries")
      .lastElementChild
      .querySelector("input")
      .focus();
  };

  // Display loaded or saved preferences.

  function display(list, message) {
    limits = list;

    dirty = false;

    fields.disabled = false;

    $("entries").replaceChildren();

    limits.forEach(edit);

    $("notice").textContent = message;

    redraw();
  }

  // Load preferences from Supabase or guest storage.

  async function load() {
    const d = level();

    if (!d) return;

    const token = ++revision;

    busy = true;

    fields.disabled = true;

    $("reloadLimits").hidden = true;

    $("notice").textContent = "Loading limits…";

    if (digits !== d) {
      dirty = false;

      limits = [];

      $("entries").replaceChildren();

      redraw();
    }

    try {
      const db = window.trainerDb;

      if (!db) {
        throw Error("Supabase is unavailable.");
      }

      const auth = await db.auth.getSession();

      if (auth.error) {
        throw auth.error;
      }

      if (token !== revision) return;

      const id =
        auth.data.session?.user.id || "guest";

      if (id !== user) {
        limits = [];

        $("entries").replaceChildren();

        redraw();
      }

      user = id;
      digits = d;

      const key =
        "math.limits.v1." + id + "." + d;

      let local = null;

      try {
        local = JSON.parse(
          localStorage.getItem(key)
        );
      } catch {
        local = null;
      }

      let list;

      if (id === "guest") {
        list = normalize(local ?? [10]);

      } else {
        const read = () => db
          .from(table)
          .select("limits")
          .eq("user_id", id)
          .eq("digits", d)
          .maybeSingle();

        let result = await read();

        if (result.error) {
          throw result.error;
        }

        // Migrate old browser-only preferences
        // when the account has no saved settings.

        if (
          !result.data &&
          local !== null &&
          token === revision
        ) {
          const saved = await db
            .from(table)
            .upsert(
              {
                user_id: id,
                digits: d,
                limits: normalize(local)
              },
              {
                onConflict: "user_id,digits",
                ignoreDuplicates: true
              }
            );

          if (saved.error) {
            throw saved.error;
          }

          result = await read();

          if (result.error) {
            throw result.error;
          }
        }

        list = normalize(
          result.data?.limits ?? [10]
        );
      }

      if (token === revision) {
        display(list, "");
      }

    } catch (error) {
      if (token !== revision) return;

      $("notice").textContent =
        "Could not load limits. " + error.message;

      $("reloadLimits").hidden = false;

    } finally {
      if (token === revision) {
        busy = false;
      }
    }
  }

  // Save edited thresholds.

  form.onsubmit = async event => {
    event.preventDefault();

    if (busy || fields.disabled) return;

    const token = revision;

    const id = user;
    const d = digits;

    try {
      const list = normalize(
        [...$("entries").children].map(line => ({
          seconds: line.querySelector(
            'input[type="number"]'
          ).valueAsNumber,

          color: line.querySelector(
            'input[type="color"]'
          ).value
        }))
      );

      busy = true;

      fields.disabled = true;

      $("notice").textContent = "Saving…";

      if (id === "guest") {
        localStorage.setItem(
          "math.limits.v1.guest." + d,
          JSON.stringify(list)
        );

      } else {
        const { error } = await window.trainerDb
          .from(table)
          .upsert(
            {
              user_id: id,
              digits: d,
              limits: list
            },
            {
              onConflict: "user_id,digits"
            }
          );

        if (error) {
          throw error;
        }
      }

      if (token === revision) {
        display(
          list,
          id === "guest"
            ? "Saved in this browser."
            : "Saved to your account."
        );
      }

    } catch (error) {
      if (token === revision) {
        $("notice").textContent =
          "Save failed. " + error.message;
      }

    } finally {
      if (token === revision) {
        busy = false;

        fields.disabled = false;
      }
    }
  };

  $("reloadLimits").onclick = load;

  // Refresh preferences when returning to the page.

  window.addEventListener("focus", () => {
    if (
      digits &&
      !busy &&
      !dirty &&
      !form.contains(document.activeElement)
    ) {
      load();
    }
  });

  // Statistic labels.

  function labels() {
    return [
      "Solved",
      "Average",
      ...limits.map(item =>
        "Under " + item.seconds + "s"
      )
    ];
  }

  // Cumulative threshold counts.

  function counts(times) {
    return limits.map(item => {
      return times.reduce((count, ms) => {
        return count +
          (ms < item.seconds * 1000 ? 1 : 0);
      }, 0);
    });
  }

  // Session summary.

  function summary(solves) {
    const times = solves.map(problem => problem.time);

    const total = times.reduce(
      (sum, ms) => sum + ms,
      0
    );

    const average = times.length
      ? (total / times.length / 1000).toFixed(2) + "s"
      : "—";

    return [
      times.length,
      average,
      ...counts(times)
    ];
  }

  // Render colored statistic indicators.

  function metrics(id, names, values) {
    const container = $(id);

    container.replaceChildren();

    const thresholdStart =
      names.length - limits.length;

    names.forEach((name, index) => {
      const group = document.createElement("div");

      const dt = document.createElement("dt");
      const dd = document.createElement("dd");

      dt.textContent = name;
      dd.textContent = values[index];

      if (index >= thresholdStart) {
        const threshold =
          limits[index - thresholdStart];

        group.style.borderLeft =
          "5px solid " + threshold.color;

        group.style.paddingLeft = "9px";
      }

      group.append(dt, dd);

      container.append(group);
    });
  }

  // Color a multiplication table cell.

  function paint(element, ms) {
    const match = limits.find(item => {
      return ms < item.seconds * 1000;
    });

    const color = match?.color || "#edf0ef";

    element.style.backgroundColor = color;

    // Select readable text against the chosen color.

    const rgb = color
      .slice(1)
      .match(/../g)
      .map(value => parseInt(value, 16) / 255)
      .map(value => {
        return value <= .04045
          ? value / 12.92
          : ((value + .055) / 1.055) ** 2.4;
      });

    const luminance =
      .2126 * rgb[0] +
      .7152 * rgb[1] +
      .0722 * rgb[2];

    element.style.color =
      luminance > .179 ? "#000000" : "#ffffff";
  }

  return {
    load,
    labels,
    counts,
    summary,
    metrics,
    paint
  };
}
