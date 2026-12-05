window.mathHistory = (() => {
  const table = "multiplication_sessions";

  let owner;

  const db = () => window.trainerDb;

  async function account() {
    if (!db()) {
      throw Error("Connect trainerDb in auth-ui.js.");
    }

    const { data, error } =
      await db().auth.getSession();

    if (error) throw error;

    return data.session?.user.id || "guest";
  }

  function begin() {
    owner = account().catch(() => null);
  }

  function prefix(user) {
    return "multiplication.v1." + user + ".";
  }

  async function upload(user, key, record) {
    const { error } = await db()
      .from(table)
      .upsert(
        {
          ...record,
          user_id: user
        },
        {
          onConflict: "user_id,id",
          ignoreDuplicates: true
        }
      );

    if (error) throw error;

    localStorage.removeItem(key);
  }

  async function save(digits, skipped, problems) {
    const record = {
      id: crypto.randomUUID(),

      finished_at: new Date().toISOString(),

      digits: digits,

      skipped: skipped,

      solves: problems.map(problem => ({
        a: problem.a,
        b: problem.b,
        time: problem.time
      }))
    };

    const user = await owner;

    if (!user) {
      throw Error(
        "Account unavailable. Check auth-ui.js."
      );
    }

    const key = prefix(user) + record.id;

    // Keep a local copy until Supabase confirms the save.

    localStorage.setItem(
      key,
      JSON.stringify(record)
    );

    if (user === "guest") {
      return "Saved in this browser.";
    }

    try {
      await upload(user, key, record);

      return "Saved to your account.";

    } catch {
      return "Saved locally. Open My Stats to retry syncing.";
    }
  }

  async function load() {
    const user = await account();

    const records = new Map();

    let warning = user === "guest"
      ? "Guest history on this browser"
      : "";

    // Retrieve locally saved sessions.

    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix(user))) {
        continue;
      }

      const record = JSON.parse(
        localStorage.getItem(key)
      );

      records.set(record.id, record);

      // Retry previously unsuccessful uploads.

      if (user !== "guest") {
        try {
          await upload(user, key, record);

        } catch {
          warning =
            "Some sessions are waiting to sync.";
        }
      }
    }

    // Retrieve the user's complete Supabase history.

    if (user !== "guest") {
      let cursor;

      try {
        while (true) {
          let query = db()
            .from(table)
            .select(
              "id,finished_at,digits,skipped,solves"
            )
            .eq("user_id", user)
            .order("id")
            .limit(100);

          if (cursor) {
            query = query.gt("id", cursor);
          }

          const { data, error } = await query;

          if (error) throw error;

          if (!data.length) break;

          for (const record of data) {
            records.set(record.id, record);
          }

          cursor = data[data.length - 1].id;
        }

      } catch {
        warning =
          "Account history unavailable or incomplete. Reload to retry.";
      }
    }

    if (await account() !== user) {
      throw Error(
        "Account changed. Reload this page."
      );
    }

    const sessions = [...records.values()].sort(
      (a, b) =>
        Date.parse(a.finished_at) -
        Date.parse(b.finished_at)
    );

    return {
      sessions,
      warning
    };
  }

  return {
    begin,
    save,
    load
  };
})();
