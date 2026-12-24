// Ergänzung für die Website: Start per Klick, Steuerung per Wischen, Pause beim Verlassen.
// Alles läuft über nachgebildete Tastendrücke, die Spiellogik in index.html bleibt unverändert.
{
    const feld = document.getElementById("gameContainer");
    const taste = (key) => document.dispatchEvent(new KeyboardEvent("keydown", { key }));

    document.documentElement.classList.toggle("eingebettet", window.self !== window.top);

    // Hell oder dunkel wie auf der Hauptseite (dort in darstellung.js gewählt)
    const farben = () => {
        try { document.documentElement.style.colorScheme = localStorage.getItem("darstellung") ?? ""; } catch { /* Speicher gesperrt */ }
    };
    farben();
    window.addEventListener("storage", farben);

    // Pfeiltasten und Leertaste sollen die Seite nicht scrollen
    window.addEventListener("keydown", (event) => {
        if (event.key === " " || event.key.startsWith("Arrow")) event.preventDefault();
    });

    feld.addEventListener("click", () => {
        if (gameState !== "playing") taste("Enter");
    });

    let start = null;
    feld.addEventListener("pointerdown", (event) => {
        start = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
    });
    feld.addEventListener("pointermove", (event) => {
        if (!start || gameState !== "playing") return;
        const x = event.clientX - start.x;
        const y = event.clientY - start.y;
        if (Math.max(Math.abs(x), Math.abs(y)) < 24) return;
        if (Math.abs(x) > Math.abs(y)) taste(x > 0 ? "ArrowRight" : "ArrowLeft");
        else taste(y > 0 ? "ArrowDown" : "ArrowUp");
        start = { x: event.clientX, y: event.clientY };
    });

    window.addEventListener("blur", () => {
        if (gameState === "playing") taste("Escape");
    });

    drawGame();
}
