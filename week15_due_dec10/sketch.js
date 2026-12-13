
let strokes = [];
let currentStroke = null;
let analyzedStrokes = [];

let isDrawing = false;
let isPlaying = false;

let scanPosition = 0;
let playStart = 0;
let playDuration = 8000;
let lastStep = -1;
let totalSteps = 64;

let musicStart = 0;
let musicEnd = 1;
let fadeLength = 0.2;

let sampleDistance = 8;
let smoothThreshold = 25;
let complexThreshold = 65;

let activeNotes = [];
let voices = [];

let notes = [493.88, 440, 392, 349.23, 329.63, 293.66, 261.63];
let noteNames = ['B', 'A', 'G', 'F', 'E', 'D', 'C'];

let rainbow = [
    '#ff526d',
    '#ff9b50',
    '#fbe66c',
    '#6be6a2',
    '#54c9f5',
    '#7585ff',
    '#c68aff'
];

let area = {};

function setup() {
    createCanvas(windowWidth, windowHeight);
    pixelDensity(1);
    updateArea();

    select('#play').mousePressed(startPlayback);
    select('#stop').mousePressed(stopPlayback);
    select('#undo').mousePressed(undoDrawing);
    select('#clear').mousePressed(clearDrawing);
    select('#save').mousePressed(saveArtwork);
    setupGestureControls();
}

function draw() {
    background('#0c101c');

    updateGestureControl();
    drawGrid();
    drawStrokes();

    if (isPlaying) {
        updatePlayback();

        if (isPlaying) {
            drawScanner();
        }
    } else {
        if (!handCursorVisible || mouseIsPressed) drawCursor();
        drawHandCursor();
    }
    drawCameraPreview();
}

function updateArea() {
    area = {
        x: 45,
        y: 90,
        w: max(1, width - 75),
        h: max(1, height - 190)
    };
}

function drawGrid() {
    let bandHeight = area.h / notes.length;

    for (let i = 0; i < notes.length; i++) {
        let y = area.y + i * bandHeight;
        let c = color(rainbow[i]);

        noStroke();
        c.setAlpha(7);
        fill(c);
        rect(area.x, y, area.w, bandHeight);

        c.setAlpha(40);
        stroke(c);
        strokeWeight(1);
        line(area.x, y, area.x + area.w, y);

        noStroke();
        fill(rainbow[i]);
        rect(area.x - 28, y + 4, 3, bandHeight - 8, 2);

        textAlign(CENTER, CENTER);
        textSize(11);
        text(noteNames[i], area.x - 13, y + bandHeight / 2);
    }

    for (let i = 0; i <= 32; i++) {
        let x = area.x + area.w * i / 32;

        stroke(255, i % 4 === 0 ? 24 : 9);
        strokeWeight(1);
        line(x, area.y, x, area.y + area.h);
    }

    noFill();
    stroke(255, 25);
    rect(area.x, area.y, area.w, area.h);
}

function getRainbowColor(ny) {
    let position = constrain(ny, 0, 1) * (rainbow.length - 1);
    let index = floor(position);
    let nextIndex = min(index + 1, rainbow.length - 1);
    let amount = position - index;

    return lerpColor(
        color(rainbow[index]),
        color(rainbow[nextIndex]),
        amount
    );
}

function insideCanvas(x, y) {
    return x >= area.x &&
        x <= area.x + area.w &&
        y >= area.y &&
        y <= area.y + area.h;
}

function normalizedPoint(x, y) {
    return {
        x: constrain((x - area.x) / area.w, 0, 1),
        y: constrain((y - area.y) / area.h, 0, 1)
    };
}

function mousePressed(event) {
    if (event && event.target.closest && event.target.closest('button')) return;
    if (isPlaying || !insideCanvas(mouseX, mouseY)) {
        return;
    }

    finishStroke();
    isDrawing = true;
    currentStroke = [normalizedPoint(mouseX, mouseY)];
    strokes.push(currentStroke);

    setStatus('DRAWING');
}

function mouseDragged() {
    if (!isDrawing || isPlaying || handDrawing) {
        return;
    }

    if (!insideCanvas(mouseX, mouseY)) {
        finishStroke();
        return;
    }

    let point = normalizedPoint(mouseX, mouseY);
    let previous = currentStroke[currentStroke.length - 1];

    if (dist(point.x, point.y, previous.x, previous.y) > 0.001) {
        currentStroke.push(point);
    }
}

function mouseReleased() {
    if (!handDrawing) finishStroke();
}

function finishStroke() {
    handDrawing = false;
    isDrawing = false;
    currentStroke = null;

    if (!isPlaying) {
        setStatus('READY TO DRAW');
    }
}

function drawStrokes() {
    strokeCap(ROUND);
    strokeJoin(ROUND);

    for (let path of strokes) {
        if (path.length === 1) {
            let p = path[0];
            let c = getRainbowColor(p.y);

            noStroke();
            fill(c);
            circle(
                area.x + p.x * area.w,
                area.y + p.y * area.h,
                4
            );
        }

        for (let i = 1; i < path.length; i++) {
            let a = path[i - 1];
            let b = path[i];

            let x1 = area.x + a.x * area.w;
            let y1 = area.y + a.y * area.h;
            let x2 = area.x + b.x * area.w;
            let y2 = area.y + b.y * area.h;

            let c = getRainbowColor((a.y + b.y) / 2);

            c.setAlpha(18);
            stroke(c);
            strokeWeight(14);
            line(x1, y1, x2, y2);

            c.setAlpha(55);
            stroke(c);
            strokeWeight(7);
            line(x1, y1, x2, y2);

            c.setAlpha(255);
            stroke(c);
            strokeWeight(3);
            line(x1, y1, x2, y2);
        }
    }
}

function drawCursor() {
    if (!insideCanvas(mouseX, mouseY)) {
        return;
    }

    let p = normalizedPoint(mouseX, mouseY);
    let c = getRainbowColor(p.y);

    noFill();
    stroke(c);
    strokeWeight(1);
    circle(mouseX, mouseY, 22);

    noStroke();
    fill(c);
    circle(mouseX, mouseY, 6);
}

function resampleStroke(path) {
    if (path.length < 2) {
        return path.map(p => ({...p}));
    }

    let result = [{...path[0]}];
    let remaining = sampleDistance;

    for (let i = 1; i < path.length; i++) {
        let a = {...path[i - 1]};
        let b = path[i];

        let distance = dist(
            a.x * area.w,
            a.y * area.h,
            b.x * area.w,
            b.y * area.h
        );

        while (distance >= remaining && distance > 0) {
            let amount = remaining / distance;

            let point = {
                x: lerp(a.x, b.x, amount),
                y: lerp(a.y, b.y, amount)
            };

            result.push(point);
            a = point;
            remaining = sampleDistance;

            distance = dist(
                a.x * area.w,
                a.y * area.h,
                b.x * area.w,
                b.y * area.h
            );
        }

        remaining -= distance;
    }

    let end = path[path.length - 1];
    let last = result[result.length - 1];

    if (dist(end.x, end.y, last.x, last.y) > 0.000001) {
        result.push({...end});
    }

    return result;
}

function smoothStroke(path) {
    return path.map((p, i) => {
        if (i === 0 || i === path.length - 1) {
            return {...p};
        }

        return {
            x: path[i - 1].x * 0.15 +
                p.x * 0.7 +
                path[i + 1].x * 0.15,

            y: path[i - 1].y * 0.15 +
                p.y * 0.7 +
                path[i + 1].y * 0.15
        };
    });
}

function calculateTurn(a, b, c) {
    let angle1 = atan2(
        (b.y - a.y) * area.h,
        (b.x - a.x) * area.w
    );

    let angle2 = atan2(
        (c.y - b.y) * area.h,
        (c.x - b.x) * area.w
    );

    let difference = abs(angle2 - angle1);

    if (difference > PI) {
        difference = TWO_PI - difference;
    }

    return degrees(difference);
}

function analyzeStroke(path) {
    let sampled = resampleStroke(path);
    let smoothed = smoothStroke(sampled);
    let turns = new Array(sampled.length).fill(0);

    for (let i = 1; i < smoothed.length - 1; i++) {
        turns[i] = calculateTurn(
            smoothed[i - 1],
            smoothed[i],
            smoothed[i + 1]
        );
    }

    return sampled.map((p, i) => {
        let curvature = 0;

        for (let j = max(0, i - 2);
            j <= min(turns.length - 1, i + 2);
            j++) {

            curvature += turns[j];
        }

        let wave = 'sine';

        if (curvature >= complexThreshold) {
            wave = 'sawtooth';
        } else if (curvature >= smoothThreshold) {
            wave = 'triangle';
        }

        return {
            x: p.x,
            y: p.y,
            curvature: curvature,
            wave: wave
        };
    });
}

function analyzeAllStrokes() {
    analyzedStrokes = strokes.map(path => analyzeStroke(path));
}

async function startPlayback() {
    if (strokes.length === 0 || isPlaying) {
        return;
    }

    try {
        await userStartAudio();
    } catch (error) {
        setStatus('AUDIO UNAVAILABLE');
        return;
    }

    finishStroke();
    analyzeAllStrokes();

    musicStart = 1;
    musicEnd = 0;

    for (let path of strokes) {
        for (let point of path) {
            musicStart = min(musicStart, point.x);
            musicEnd = max(musicEnd, point.x);
        }
    }

    isPlaying = true;
    scanPosition = 0;
    lastStep = -1;
    activeNotes = [];
    playStart = millis();

    setStatus('PLAYING');
}

function updatePlayback() {
    scanPosition = (millis() - playStart) / playDuration;

    if (scanPosition >= 1) {
        stopPlayback();
        return;
    }

    let step = floor(scanPosition * totalSteps);

    if (step !== lastStep) {
        lastStep = step;

        let sampleX = (step + 0.5) / totalSteps;
        activeNotes = findNotes(sampleX);

        for (let note of activeNotes) {
            playNote(
                note.index,
                activeNotes.length,
                note.wave,
                sampleX
            );
        }

        if (activeNotes.length > 0) {
            let types = [...new Set(
                activeNotes.map(note => note.wave.toUpperCase())
            )];

            setStatus('PLAYING · ' + types.join(' + '));
        } else {
            setStatus('PLAYING');
        }
    }
}

function findNotes(scanX) {
    let found = new Map();
    let halfStep = 0.5 / totalSteps;

    let scanLeft = max(0, scanX - halfStep);
    let scanRight = min(1, scanX + halfStep);

    function addNote(y, wave, curvature) {
        let index = constrain(
            floor(y * notes.length),
            0,
            notes.length - 1
        );

        let existing = found.get(index);

        if (!existing || curvature > existing.curvature) {
            found.set(index, {
                index: index,
                y: y,
                wave: wave,
                curvature: curvature
            });
        }
    }

    for (let path of analyzedStrokes) {
        if (path.length === 1) {
            let p = path[0];

            if (p.x >= scanLeft && p.x <= scanRight) {
                addNote(p.y, p.wave, p.curvature);
            }
        }

        for (let i = 1; i < path.length; i++) {
            let a = path[i - 1];
            let b = path[i];

            let left = min(a.x, b.x);
            let right = max(a.x, b.x);

            if (right < scanLeft || left > scanRight) {
                continue;
            }

            let feature = a.curvature > b.curvature ? a : b;

            if (abs(b.x - a.x) < 0.0001) {
                let low = min(a.y, b.y);
                let high = max(a.y, b.y);

                addNote(low, feature.wave, feature.curvature);
                addNote(high, feature.wave, feature.curvature);

                for (let j = 0; j < notes.length; j++) {
                    let y = (j + 0.5) / notes.length;

                    if (y >= low && y <= high) {
                        addNote(y, feature.wave, feature.curvature);
                    }
                }

                continue;
            }

            let intersectionX = constrain(scanX, left, right);
            let amount = (intersectionX - a.x) / (b.x - a.x);
            let y = lerp(a.y, b.y, amount);

            addNote(y, feature.wave, feature.curvature);
        }
    }

    return Array.from(found.values());
}

function playNote(index, count, wave, position) {
    let osc = new p5.Oscillator(wave);

    let musicRange = musicEnd - musicStart;
    let fadeStart = musicEnd - musicRange * fadeLength;
    let fade = 1;

    if (musicRange > 0.02 && position > fadeStart) {
        let progress = map(
            position,
            fadeStart,
            musicEnd,
            0,
            1
        );

        progress = constrain(progress, 0, 1);
        fade = lerp(1, 0.05, (1 - cos(progress * PI)) / 2);
    }

    let waveVolume = {
        sine: 0.15,
        triangle: 0.12,
        sawtooth: 0.055
    };

    let volume = waveVolume[wave] / max(1, count) * fade;

    osc.freq(notes[index]);
    osc.amp(0);
    osc.start();

    osc.amp(volume, 0.02);
    osc.amp(0, 0.16, 0.06);
    osc.stop(0.24);

    voices.push(osc);

    setTimeout(() => {
        osc.dispose();
        voices = voices.filter(voice => voice !== osc);
    }, 350);
}

function drawScanner() {
    let x = area.x + scanPosition * area.w;

    stroke(255, 230, 160, 15);
    strokeWeight(16);
    line(x, area.y, x, area.y + area.h);

    stroke(255, 230, 160, 60);
    strokeWeight(6);
    line(x, area.y, x, area.y + area.h);

    stroke('#fff1ba');
    strokeWeight(1.5);
    line(x, area.y, x, area.y + area.h);

    for (let note of activeNotes) {
        let y = area.y + note.y * area.h;
        let pulse = 22 + sin(frameCount * 0.2) * 8;
        let c = color(rainbow[note.index]);

        noFill();
        c.setAlpha(90);
        stroke(c);
        strokeWeight(1);
        circle(x, y, pulse);

        c.setAlpha(30);
        fill(c);
        noStroke();
        circle(x, y, pulse);

        fill('#fff1ba');
        circle(x, y, 7);
    }

    noStroke();
    fill(255, 40);
    rect(area.x, area.y + area.h + 15, area.w, 2);

    fill('#fff1ba');
    rect(
        area.x,
        area.y + area.h + 15,
        area.w * scanPosition,
        2
    );
}

function stopPlayback() {
    isPlaying = false;
    scanPosition = 0;
    activeNotes = [];

    for (let voice of voices) {
        voice.amp(0, 0.02);
    }

    setStatus('READY TO DRAW');
}

function undoDrawing() {
    if (isPlaying) {
        stopPlayback();
    }

    finishStroke();
    strokes.pop();

    setStatus('READY TO DRAW');
}

function clearDrawing() {
    finishStroke();
    stopPlayback();

    strokes = [];
    analyzedStrokes = [];
    currentStroke = null;
    isDrawing = false;

    setStatus('READY TO DRAW');
}

function keyPressed(event) {
    if (key.toLowerCase() === 'd') showCameraPreview = !showCameraPreview;
    if ((event.ctrlKey || event.metaKey) &&
        key.toLowerCase() === 'z') {

        undoDrawing();
        return false;
    }
}

function setStatus(message) {
    select('#status').html(message);
}

function windowResized() {
    finishStroke();
    handCursorVisible = false;
    if (isPlaying) {
        stopPlayback();
    }

    resizeCanvas(windowWidth, windowHeight);
    updateArea();
}

function saveArtwork() {
    if (strokes.length === 0) {
        return;
    }

    background('#0c101c');
    drawGrid();
    drawStrokes();

    let artwork = get(
        area.x - 35,
        area.y - 10,
        area.w + 45,
        area.h + 20
    );

    let timestamp =
        year() + '-' +
        nf(month(), 2) + '-' +
        nf(day(), 2) + '_' +
        nf(hour(), 2) + '-' +
        nf(minute(), 2) + '-' +
        nf(second(), 2);

    artwork.save('Sonic-Canvas_' + timestamp, 'png');
}