
let handPoseModel;
let handVideo;
let cameraEnabled = false;
let cameraLoading = false;
let cameraSession = 0;
let detectedHands = [];
let lastHandUpdate = 0;

let handDrawing = false;
let handCursorVisible = false;
let showCameraPreview = true;

let handX = 0;
let handY = 0;
let handEasing = 0.4;
let handUpdateTimeout = 1500;

let stableGesture = 'NEUTRAL';
let candidateGesture = 'NEUTRAL';
let candidateSince = 0;
let palmLocked = false;

let pointConfirmTime = 80;
let stopConfirmTime = 150;
let palmConfirmTime = 350;

function mouseDrawingActive() {
    return isDrawing && !handDrawing;
}

function preload() {
    handPoseModel = ml5.handPose({
        maxHands: 1,
        flipped: false
    });
}

function setupGestureControls() {
    select('#camera').mousePressed(toggleCamera);
}

async function toggleCamera() {
    if (cameraLoading) return;

    if (cameraEnabled) {
        disableCamera();
        return;
    }

    cameraLoading = true;

    let button = select('#camera');
    button.attribute('disabled', '');
    button.html('LOADING');

    let stream;
    let session = ++cameraSession;

    try {
        await userStartAudio();

        stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: 640,
                height: 480,
                facingMode: 'user'
            },
            audio: false
        });

        handVideo = createVideo([]);
        handVideo.elt.srcObject = stream;
        handVideo.elt.muted = true;
        handVideo.elt.playsInline = true;
        handVideo.hide();

        await handVideo.elt.play();

        handVideo.size(
            handVideo.elt.videoWidth || 640,
            handVideo.elt.videoHeight || 480
        );

        cameraEnabled = true;
        lastHandUpdate = millis();

        handPoseModel.detectStart(handVideo, results => {
            if (!cameraEnabled || session !== cameraSession) {
                return;
            }

            detectedHands = results || [];
            lastHandUpdate = millis();

            let points = detectedHands[0]?.keypoints;

            if (!points || points.length < 21) {
                resetHand();
                return;
            }

            let raw = classifyHand(points);

            if (raw !== candidateGesture) {
                candidateGesture = raw;
                candidateSince = millis();
            }

            let delay = raw === 'PALM'
                ? palmConfirmTime
                : raw === 'POINT'
                    ? pointConfirmTime
                    : stopConfirmTime;

            if (millis() - candidateSince >= delay) {
                stableGesture = raw;

                if (raw !== 'PALM') {
                    palmLocked = false;
                }
            }
        });

        button.addClass('active');
        button.html('CAMERA OFF');

    } catch (error) {
        console.error(error);

        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }

        disableCamera();
        setStatus('CAMERA UNAVAILABLE');

    } finally {
        cameraLoading = false;
        button.removeAttribute('disabled');
    }
}

function resetHand() {
    if (handDrawing) {
        finishStroke();
    }

    handCursorVisible = false;
    stableGesture = 'NEUTRAL';
    candidateGesture = 'NEUTRAL';
    candidateSince = millis();
    palmLocked = false;
}

function disableCamera() {
    cameraSession++;

    let wasEnabled = cameraEnabled;
    cameraEnabled = false;

    if (wasEnabled) {
        handPoseModel.detectStop();
    }

    if (handVideo) {
        let stream = handVideo.elt.srcObject;

        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }

        handVideo.elt.srcObject = null;
        handVideo.remove();
        handVideo = null;
    }

    detectedHands = [];

    resetHand();

    select('#camera').removeClass('active');
    select('#camera').html('CAMERA ON');

    if (!isPlaying) {
        setStatus('READY TO DRAW');
    }
}

function fingerExtended(points, base, joint, tip) {
    let a = points[base];
    let b = points[joint];
    let c = points[tip];

    let ux = a.x - b.x;
    let uy = a.y - b.y;
    let vx = c.x - b.x;
    let vy = c.y - b.y;

    let lengthU = sqrt(ux * ux + uy * uy);
    let lengthV = sqrt(vx * vx + vy * vy);

    if (!lengthU || !lengthV) {
        return false;
    }

    let cosine = (ux * vx + uy * vy) /
        (lengthU * lengthV);

    let angle = degrees(
        acos(constrain(cosine, -1, 1))
    );

    let wrist = points[0];

    return angle > 155 &&
        dist(wrist.x, wrist.y, c.x, c.y) >
        dist(wrist.x, wrist.y, b.x, b.y) * 1.12;
}

function classifyHand(points) {
    let index = fingerExtended(points, 5, 6, 8);
    let middle = fingerExtended(points, 9, 10, 12);
    let ring = fingerExtended(points, 13, 14, 16);
    let pinky = fingerExtended(points, 17, 18, 20);

    if (index && !middle && !ring && !pinky) {
        return 'POINT';
    }

    if (index && middle && ring && pinky) {
        return 'PALM';
    }

    return 'NEUTRAL';
}

function updateGestureControl() {
    if (!cameraEnabled) {
        return;
    }

    if (
        !detectedHands.length ||
        millis() - lastHandUpdate > handUpdateTimeout
    ) {
        resetHand();

        if (!isPlaying && !mouseDrawingActive()) {
            setStatus(
                detectedHands.length
                    ? 'TRACKING DELAY'
                    : 'SHOW YOUR HAND'
            );
        }

        return;
    }

    if (isPlaying || mouseDrawingActive()) {
        if (handDrawing) {
            finishStroke();
        }

        handCursorVisible = false;

        if (stableGesture === 'PALM') {
            palmLocked = true;
        }

        return;
    }

    let tip = detectedHands[0].keypoints?.[8];

    if (
        !tip ||
        !Number.isFinite(tip.x) ||
        !Number.isFinite(tip.y)
    ) {
        return;
    }

    let targetX = constrain(
    map(
        tip.x,
        handVideo.width * 0.2,
        handVideo.width * 0.8,
        area.x + area.w,
        area.x
    ),
    area.x,
    area.x + area.w
);

let targetY = constrain(
    map(
        tip.y,
        handVideo.height * 0.15,
        handVideo.height * 0.5,
        area.y,
        area.y + area.h
    ),
    area.y,
    area.y + area.h
);

    handX = handCursorVisible
        ? lerp(handX, targetX, handEasing)
        : targetX;

    handY = handCursorVisible
        ? lerp(handY, targetY, handEasing)
        : targetY;

    handCursorVisible = true;

    if (
        stableGesture === 'POINT' &&
        (
            candidateGesture !== 'PALM' ||
            millis() - candidateSince < stopConfirmTime
        )
    ) {
        if (
            !handDrawing &&
            !isDrawing &&
            candidateGesture === 'POINT'
        ) {
            handDrawing = true;
            isDrawing = true;

            currentStroke = [
                normalizedPoint(handX, handY)
            ];

            strokes.push(currentStroke);
        }

        if (handDrawing && currentStroke) {
            let point = normalizedPoint(handX, handY);

            let previous =
                currentStroke[currentStroke.length - 1];

            if (
                dist(
                    point.x * area.w,
                    point.y * area.h,
                    previous.x * area.w,
                    previous.y * area.h
                ) > 2
            ) {
                currentStroke.push(point);
            }

            setStatus('GESTURE · DRAWING');
        }

    } else {
        if (handDrawing) {
            finishStroke();
        }

        if (
            stableGesture === 'PALM' &&
            candidateGesture === 'PALM' &&
            !palmLocked
        ) {
            palmLocked = true;
            startPlayback();

        } else if (!isPlaying) {
            setStatus('GESTURE · ' + stableGesture);
        }
    }
}

function drawHandCursor() {
    if (
        !cameraEnabled ||
        !handCursorVisible ||
        isPlaying ||
        mouseDrawingActive()
    ) {
        return;
    }

    push();

    let c = getRainbowColor(
        normalizedPoint(handX, handY).y
    );

    noFill();
    stroke(c);
    strokeWeight(1.5);

    circle(
        handX,
        handY,
        handDrawing ? 28 : 18
    );

    noStroke();
    fill(c);

    circle(
        handX,
        handY,
        handDrawing ? 8 : 4
    );

    pop();
}

function drawCameraPreview() {
    if (
        !cameraEnabled ||
        !handVideo ||
        !showCameraPreview
    ) {
        return;
    }

    let w = min(180, area.w * 0.25);
    let h = w * handVideo.height / handVideo.width;

    let x = area.x + area.w - w - 10;
    let y = area.y + area.h - h - 10;

    push();

    translate(x + w, y);
    scale(-1, 1);

    image(handVideo, 0, 0, w, h);

    let points = detectedHands[0]?.keypoints;

    if (points && points.length >= 21) {
        let connections = [
            [0, 1], [1, 2], [2, 3], [3, 4],
            [0, 5], [5, 6], [6, 7], [7, 8],
            [5, 9], [9, 10], [10, 11], [11, 12],
            [9, 13], [13, 14], [14, 15], [15, 16],
            [13, 17], [17, 18], [18, 19], [19, 20],
            [17, 0]
        ];

        stroke(
            stableGesture === 'POINT'
                ? '#6be6a2'
                : stableGesture === 'PALM'
                    ? '#fbe66c'
                    : '#8490a7'
        );

        strokeWeight(1);

        for (let [a, b] of connections) {
            line(
                points[a].x / handVideo.width * w,
                points[a].y / handVideo.height * h,
                points[b].x / handVideo.width * w,
                points[b].y / handVideo.height * h
            );
        }
    }

    pop();

    push();

    noStroke();
    fill('#0c101c');
    rect(x, y, w, 20);

    fill('#6be6a2');
    textAlign(LEFT, CENTER);
    textSize(10);

    text(
        'LIVE · ' + stableGesture,
        x + 8,
        y + 10
    );

    pop();
}
