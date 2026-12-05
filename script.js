
const MAX_COLORS = 6;
const SUGGESTION_COUNT = 35;
const SECOND_SUGGESTION_COUNT = 35;

const LIGHTNESS_TOLERANCE = 0.12;
const SATURATION_TOLERANCE = 0.045;
const MIN_HUE_DISTANCE = 10;

const CRITERIA = ["temperature", "lightness", "saturation"];

let firstColor = null;
let palettes = {};


// ---------- COLOUR INPUT ----------

function validHex(hex) {
    return /^#[0-9a-fA-F]{6}$/.test(hex);
}

function setupPicker(picker, input, preview) {

    function update(color) {
        preview.style.backgroundColor = color;
        input.value = color.toUpperCase();
    }

    picker.addEventListener("input", () => update(picker.value));

    input.addEventListener("input", () => {
        if (validHex(input.value)) {
            picker.value = input.value;
            preview.style.backgroundColor = input.value;
        }
    });

    update(picker.value);

    return () => input.value.toUpperCase();
}

const getFirstColor = setupPicker(
    document.getElementById("colorPicker"),
    document.getElementById("hexInput"),
    document.getElementById("colorPreview")
);

const secondPicker = document.getElementById("secondPicker");
const secondHex = document.getElementById("secondHex");
const secondPreview = document.getElementById("secondPreview");

const getSecondColor = setupPicker(
    secondPicker,
    secondHex,
    secondPreview
);


// ---------- COLOUR CONVERSION ----------

function hexToRgb(hex) {
    hex = hex.replace("#", "");

    return [
        parseInt(hex.substring(0, 2), 16),
        parseInt(hex.substring(2, 4), 16),
        parseInt(hex.substring(4, 6), 16)
    ];
}

function linearize(x) {
    x /= 255;

    return x <= 0.04045
        ? x / 12.92
        : Math.pow((x + 0.055) / 1.055, 2.4);
}

function getColorProperties(hex) {

    let [r, g, b] = hexToRgb(hex);

    r = linearize(r);
    g = linearize(g);
    b = linearize(b);

    let l = 0.4122214708*r + 0.5363325363*g + 0.0514459929*b;
    let m = 0.2119034982*r + 0.6806995451*g + 0.1073969566*b;
    let s = 0.0883024619*r + 0.2817188376*g + 0.6299787005*b;

    l = Math.cbrt(l);
    m = Math.cbrt(m);
    s = Math.cbrt(s);

    const L =
        0.2104542553*l +
        0.7936177850*m -
        0.0040720468*s;

    const a =
        1.9779984951*l -
        2.4285922050*m +
        0.4505937099*s;

    const bb =
        0.0259040371*l +
        0.7827717662*m -
        0.8086757660*s;

    const chroma = Math.sqrt(a*a + bb*bb);

    return { L, a, bb, chroma };
}


// ---------- HUE ----------

function getHue(hex) {

    const [r, g, b] = hexToRgb(hex).map(v => v / 255);

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;

    if (delta === 0) return 360;

    if (max === r) {
        return (60 * ((g - b) / delta) + 360) % 360;
    }

    if (max === g) {
        return 60 * ((b - r) / delta + 2);
    }

    return 60 * ((r - g) / delta + 4);
}

function sortByHue(colors) {
    return [...colors].sort((a, b) => getHue(a) - getHue(b));
}


// ---------- HUE CLASH CHECK ----------

function hueDistance(color1, color2) {

    const h1 = getHue(color1);
    const h2 = getHue(color2);

    const difference = Math.abs(h1 - h2);

    return Math.min(difference, 360 - difference);
}

function hasClashingHue(candidate, chosenColors) {

    // Neutral colours do not have a meaningful hue.
    if (getTemperature(candidate) === "neutral") {
        return false;
    }

    return chosenColors.some(color => {

        if (getTemperature(color) === "neutral") {
            return false;
        }

        return hueDistance(candidate, color) < MIN_HUE_DISTANCE;
    });
}


// ---------- TEMPERATURE ----------

function getTemperature(hex) {

    const { chroma } = getColorProperties(hex);

    if (chroma < 0.025) return "neutral";

    const hue = getHue(hex);

    return hue < 90 || hue >= 300 ? "warm" : "cool";
}


// ---------- MATCHING CRITERIA ----------

function matches(color1, color2, criterion) {

    const p1 = getColorProperties(color1);
    const p2 = getColorProperties(color2);

    if (criterion === "temperature") {

        const t1 = getTemperature(color1);
        const t2 = getTemperature(color2);

        return t1 === "neutral" ||
               t2 === "neutral" ||
               t1 === t2;
    }

    if (criterion === "lightness") {
        return Math.abs(p1.L - p2.L) <= LIGHTNESS_TOLERANCE;
    }

    if (criterion === "saturation") {
        return Math.abs(p1.chroma - p2.chroma) <= SATURATION_TOLERANCE;
    }

    return false;
}

function matchingCriteria(color1, color2) {
    return CRITERIA.filter(criterion =>
        matches(color1, color2, criterion)
    );
}

function matchesPalette(candidate, palette, criterion) {
    return palette.every(color =>
        matches(candidate, color, criterion)
    );
}


// ---------- COLOUR DISTANCE ----------

function colorDistance(color1, color2) {

    const p1 = getColorProperties(color1);
    const p2 = getColorProperties(color2);

    return Math.sqrt(
        (p1.L - p2.L) ** 2 +
        (p1.a - p2.a) ** 2 +
        (p1.bb - p2.bb) ** 2
    );
}


// ---------- RANDOM COLOUR GENERATION ----------

function randomColor() {

    const hue = Math.random() * 360;
    const saturation = Math.random();
    const value = 0.2 + Math.random() * 0.8;

    const c = value * saturation;
    const x = c * (1 - Math.abs((hue / 60) % 2 - 1));
    const m = value - c;

    let rgb;

    if (hue < 60) rgb = [c, x, 0];
    else if (hue < 120) rgb = [x, c, 0];
    else if (hue < 180) rgb = [0, c, x];
    else if (hue < 240) rgb = [0, x, c];
    else if (hue < 300) rgb = [x, 0, c];
    else rgb = [c, 0, x];

    return "#" + rgb.map(v =>
        Math.round((v + m) * 255)
            .toString(16).padStart(2, "0")
    ).join("").toUpperCase();
}


// ---------- SUGGESTION DISPLAY ----------

function createSuggestion(color, onClick) {

    const item = document.createElement("div");
    item.className = "suggestion";

    const swatch = document.createElement("div");
    swatch.className = "swatch";
    swatch.style.backgroundColor = color;

    const label = document.createElement("div");
    label.className = "swatch-label";
    label.textContent = color;

    if (onClick) {
        swatch.addEventListener("click", onClick);
    } else {
        swatch.style.cursor = "default";
    }

    item.append(swatch, label);

    return item;
}


// ---------- FIRST COLOUR SUGGESTIONS ----------

function generateRandomSuggestions() {

    const suggestions = new Set();

    while (suggestions.size < SUGGESTION_COUNT) {
        suggestions.add(randomColor());
    }

    return sortByHue([...suggestions]);
}

function renderFirstSuggestions() {

    const container = document.getElementById("firstSuggestions");
    container.innerHTML = "";

    const suggestions = generateRandomSuggestions();

    suggestions.forEach(color => {

        const item = createSuggestion(color, () => {
            document.getElementById("colorPicker").value = color;
            document.getElementById("hexInput").value = color;
            document.getElementById("colorPreview").style.backgroundColor = color;
        });

        container.appendChild(item);
    });
}


// ---------- SECOND COLOUR SUGGESTIONS ----------

function generateSecondSuggestions(firstColor) {

    const candidates = new Set();
    let attempts = 0;

    while (
        candidates.size < SECOND_SUGGESTION_COUNT &&
        attempts < 500000
    ) {
        const candidate = randomColor();
        attempts++;

        if (candidate === firstColor) continue;

        if (hasClashingHue(candidate, [firstColor])) continue;

        const shared = matchingCriteria(firstColor, candidate);

        if (shared.length === 2) {
            candidates.add(candidate);
        }
    }

    return sortByHue([...candidates]);
}

function renderSecondSuggestions() {

    const container = document.getElementById("secondSuggestions");
    container.innerHTML = "";

    const suggestions = generateSecondSuggestions(firstColor);

    if (suggestions.length === 0) {
        container.textContent = "No suggestions found. Try again!";
        return;
    }

    suggestions.forEach(color => {

        const item = createSuggestion(color, () => {
            secondPicker.value = color;
            secondHex.value = color;
            secondPreview.style.backgroundColor = color;

            updateSecondStatus();
        });

        container.appendChild(item);
    });
}


// ---------- CLOSEST ACCEPTABLE SECOND COLOURS ----------

function generateClosestSecondSuggestions(inputColor, count = 8) {

    const candidates = new Set();

    for (let i = 0; i < 8000; i++) {

        const candidate = randomColor();

        if (candidate === inputColor) continue;
        if (candidate === firstColor) continue;

        if (hasClashingHue(candidate, [firstColor])) continue;

        if (matchingCriteria(firstColor, candidate).length > 0) {
            candidates.add(candidate);
        }
    }

    return [...candidates]
        .sort((a, b) =>
            colorDistance(a, inputColor) -
            colorDistance(b, inputColor)
        )
        .slice(0, count);
}


// ---------- SECOND COLOUR LIVE CHECK ----------

function updateSecondStatus() {

    const color = secondHex.value.trim().toUpperCase();

    const status = document.getElementById("secondMatchStatus");
    const heading = document.getElementById("secondClosestHeading");
    const container = document.getElementById("secondClosestSuggestions");

    heading.classList.add("hidden");
    container.classList.add("hidden");
    container.innerHTML = "";

    if (!validHex(color)) {
        status.textContent = "Enter a valid HEX colour.";
        status.className = "match-status invalid";
        return;
    }

    if (color === firstColor) {
        status.textContent = "This is already your first colour.";
        status.className = "match-status invalid";
        return;
    }

    if (hasClashingHue(color, [firstColor])) {
        status.textContent = "✕ This colour is too close in hue to your first colour.";
        status.className = "match-status invalid";
    } else if (matchingCriteria(firstColor, color).length > 0) {
        status.textContent = "✓ This colour is acceptable!";
        status.className = "match-status valid";
        return;
    } else {
        status.textContent = "✕ This colour doesn't match any criteria.";
        status.className = "match-status invalid";
    }

    const suggestions = generateClosestSecondSuggestions(color);

    if (suggestions.length === 0) return;

    heading.classList.remove("hidden");
    container.classList.remove("hidden");

    suggestions.forEach(suggestion => {

        const item = createSuggestion(suggestion, () => {

            secondPicker.value = suggestion;
            secondHex.value = suggestion;
            secondPreview.style.backgroundColor = suggestion;

            updateSecondStatus();
        });

        container.appendChild(item);
    });
}

secondPicker.addEventListener("input", updateSecondStatus);
secondHex.addEventListener("input", updateSecondStatus);


// ---------- PALETTE SUGGESTIONS ----------

function generateSuggestions(palette, criterion) {

    const suggestions = new Set();
    let attempts = 0;

    while (
        suggestions.size < SUGGESTION_COUNT &&
        attempts < 1000000
    ) {
        const candidate = randomColor();
        attempts++;

        if (palette.includes(candidate)) continue;

        if (hasClashingHue(candidate, palette)) continue;

        if (matchesPalette(candidate, palette, criterion)) {
            suggestions.add(candidate);
        }
    }

    return sortByHue([...suggestions]);
}


// ---------- CLOSEST MATCHING SUGGESTIONS ----------

function generateClosestSuggestions(
    inputColor,
    palette,
    criterion,
    count = 8
) {

    const candidates = new Set();

    for (let i = 0; i < 8000; i++) {

        const candidate = randomColor();

        if (candidate === inputColor) continue;
        if (palette.includes(candidate)) continue;

        if (hasClashingHue(candidate, palette)) continue;

        if (matchesPalette(candidate, palette, criterion)) {
            candidates.add(candidate);
        }
    }

    return [...candidates]
        .sort((a, b) =>
            colorDistance(a, inputColor) -
            colorDistance(b, inputColor)
        )
        .slice(0, count);
}


// ---------- CHOSEN COLOURS DISPLAY ----------

function renderChosenColors() {

    const container = document.getElementById("chosenColors");
    container.innerHTML = "";

    const chosen = new Set();

    Object.values(palettes).forEach(palette => {
        palette.forEach(color => chosen.add(color));
    });

    sortByHue([...chosen]).forEach(color => {
        container.appendChild(createSuggestion(color, null));
    });
}


// ---------- LIVE CUSTOM COLOUR CHECK ----------

function createPalettePicker(criterion, palette) {

    const wrapper = document.createElement("div");
    wrapper.className = "palette-picker";

    const heading = document.createElement("h4");
    heading.textContent = "Choose your own colour";

    const pickerRow = document.createElement("div");
    pickerRow.className = "picker";

    const picker = document.createElement("input");
    picker.type = "color";
    picker.value = "#642D3D";

    const hexInput = document.createElement("input");
    hexInput.type = "text";
    hexInput.value = "#642D3D";
    hexInput.maxLength = 7;
    hexInput.placeholder = "#RRGGBB";

    pickerRow.append(picker, hexInput);

    const preview = document.createElement("div");
    preview.className = "palette-preview";
    preview.style.backgroundColor = picker.value;

    const status = document.createElement("p");
    status.className = "match-status";

    const suggestionsHeading = document.createElement("h4");
    suggestionsHeading.textContent = "Closest matching colours";
    suggestionsHeading.classList.add("hidden");

    const suggestionsContainer = document.createElement("div");
    suggestionsContainer.className = "closest-suggestions";
    suggestionsContainer.classList.add("hidden");

    const addButton = document.createElement("button");
    addButton.textContent = "Add custom colour";

    function updateStatus() {

        const color = hexInput.value.trim().toUpperCase();

        suggestionsHeading.classList.add("hidden");
        suggestionsContainer.classList.add("hidden");
        suggestionsContainer.innerHTML = "";

        if (!validHex(color)) {
            status.textContent = "Enter a valid HEX colour.";
            status.className = "match-status invalid";
            return;
        }

        if (palette.includes(color)) {
            status.textContent = "This colour is already in the palette.";
            status.className = "match-status invalid";
            return;
        }

        if (hasClashingHue(color, palette)) {
            status.textContent = "✕ This colour is too close in hue to an existing colour.";
            status.className = "match-status invalid";
        } else if (matchesPalette(color, palette, criterion)) {
            status.textContent = "✓ Matches all previous colours!";
            status.className = "match-status valid";
            return;
        } else {
            status.textContent =
                "✕ Doesn't match every previous colour yet.";
            status.className = "match-status invalid";
        }

        const suggestions = generateClosestSuggestions(
            color,
            palette,
            criterion
        );

        if (suggestions.length === 0) return;

        suggestionsHeading.classList.remove("hidden");
        suggestionsContainer.classList.remove("hidden");

        suggestions.forEach(suggestion => {

            const item = createSuggestion(suggestion, () => {

                picker.value = suggestion;
                hexInput.value = suggestion;
                preview.style.backgroundColor = suggestion;

                updateStatus();
            });

            suggestionsContainer.appendChild(item);
        });
    }

    picker.addEventListener("input", () => {
        hexInput.value = picker.value.toUpperCase();
        preview.style.backgroundColor = picker.value;
        updateStatus();
    });

    hexInput.addEventListener("input", () => {

        const color = hexInput.value.trim();

        if (validHex(color)) {
            picker.value = color;
            preview.style.backgroundColor = color;
        }

        updateStatus();
    });

    addButton.addEventListener("click", () => {

        const color = hexInput.value.trim().toUpperCase();

        if (!validHex(color)) {
            updateStatus();
            return;
        }

        if (hasClashingHue(color, palette)) {
            updateStatus();
            return;
        }

        if (!matchesPalette(color, palette, criterion)) {
            updateStatus();
            return;
        }

        addColor(criterion, color);
    });

    updateStatus();

    wrapper.append(
        heading,
        pickerRow,
        preview,
        status,
        suggestionsHeading,
        suggestionsContainer,
        addButton
    );

    return wrapper;
}


// ---------- FINAL PALETTE VIEW ----------

function showFinalPalette(criterion) {

    const palette = palettes[criterion];

    const title = document.getElementById("finalPaletteTitle");
    const container = document.getElementById("finalPaletteSwatches");

    title.textContent = criterion.toUpperCase() + " PALETTE";
    container.innerHTML = "";

    sortByHue(palette).forEach(color => {

        const item = document.createElement("div");
        item.className = "final-palette-item";

        const swatch = document.createElement("div");
        swatch.className = "final-palette-swatch";
        swatch.style.backgroundColor = color;

        const label = document.createElement("div");
        label.className = "final-palette-label";
        label.textContent = color;

        item.append(swatch, label);
        container.appendChild(item);
    });

    document.getElementById("resultsSection").classList.add("hidden");
    document.getElementById("finalPaletteSection").classList.remove("hidden");
}

document.getElementById("backToPalettes").addEventListener("click", () => {
    document.getElementById("finalPaletteSection").classList.add("hidden");
    document.getElementById("resultsSection").classList.remove("hidden");
});


// ---------- DISPLAY PALETTES ----------

function renderPalettes() {

    const container = document.getElementById("palettes");
    container.innerHTML = "";

    renderChosenColors();

    for (const [criterion, palette] of Object.entries(palettes)) {

        const section = document.createElement("div");
        section.className = "palette";

        const heading = document.createElement("h3");
        heading.textContent = criterion.toUpperCase();

        section.appendChild(heading);

        const finishButton = document.createElement("button");
        finishButton.textContent = "THAT'S IT";
        finishButton.addEventListener("click", () => {
            showFinalPalette(criterion);
        });

        section.appendChild(finishButton);

        const swatches = document.createElement("div");
        swatches.className = "swatches";

        palette.forEach(color => {
            swatches.appendChild(createSuggestion(color, null));
        });

        section.appendChild(swatches);

        if (palette.length < MAX_COLORS) {

            const suggestions = generateSuggestions(
                palette,
                criterion
            );

            const suggestionContainer = document.createElement("div");
            suggestionContainer.className = "suggestions";

            suggestions.forEach(color => {

                const item = createSuggestion(color, () => {
                    addColor(criterion, color);
                });

                suggestionContainer.appendChild(item);
            });

            section.appendChild(suggestionContainer);

            section.appendChild(
                createPalettePicker(criterion, palette)
            );

        } else {

            const done = document.createElement("p");
            done.textContent = "Palette complete!";
            section.appendChild(done);
        }

        container.appendChild(section);
    }
}


// ---------- ADD COLOUR ----------

function addColor(criterion, color) {

    const palette = palettes[criterion];

    color = color.toUpperCase();

    if (hasClashingHue(color, palette)) {
        alert("This colour is too close in hue to an existing colour.");
        return;
    }

    if (!matchesPalette(color, palette, criterion)) {
        alert(
            "This colour does not match every colour " +
            "in this palette using " + criterion + "."
        );
        return;
    }

    if (palette.includes(color)) {
        alert("This colour is already in the palette.");
        return;
    }

    if (palette.length >= MAX_COLORS) return;

    palette.push(color);

    renderPalettes();
}


// ---------- CONFIRM FIRST COLOUR ----------

document.getElementById("confirmFirst").addEventListener("click", () => {

    const color = getFirstColor();

    if (!validHex(color)) {
        alert("Invalid HEX colour.");
        return;
    }

    firstColor = color;

    document.getElementById("firstColorSwatch").style.backgroundColor = color;
    document.getElementById("firstColorHex").textContent = color;

    document.getElementById("startSection").classList.add("hidden");
    document.getElementById("secondSection").classList.remove("hidden");

    renderSecondSuggestions();
    updateSecondStatus();
});


// ---------- CONFIRM SECOND COLOUR ----------

document.getElementById("confirmSecond").addEventListener("click", () => {

    const secondColor = getSecondColor();

    if (!validHex(secondColor)) {
        alert("Invalid HEX colour.");
        return;
    }

    if (hasClashingHue(secondColor, [firstColor])) {
        alert("These colours are too close in hue. Try another colour!");
        updateSecondStatus();
        return;
    }

    const shared = matchingCriteria(firstColor, secondColor);

    if (shared.length === 0) {
        alert(
            "These colours don't share any of our criteria. " +
            "Try another colour!"
        );
        updateSecondStatus();
        return;
    }

    palettes = {};

    shared.forEach(criterion => {
        palettes[criterion] = [firstColor, secondColor];
    });

    document.getElementById("secondSection").classList.add("hidden");
    document.getElementById("resultsSection").classList.remove("hidden");

    renderPalettes();
});


// ---------- INITIALIZE ----------

renderFirstSuggestions();

