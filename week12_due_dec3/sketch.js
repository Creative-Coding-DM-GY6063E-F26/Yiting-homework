
let model;
let webcam;

let gesture = 'Neutral';
let candidate = 'Neutral';
let candidateCount = 0;

let confidence = 0;
let predictions = [];

let catY;
let ready = false;
let showDebug = false;

let loadingStatus = 'Loading model...';

const pointThreshold = 0.8;
const scissorsThreshold = 0.65;
const neutralThreshold = 0.8;

const modelURL =
  'https://teachablemachine.withgoogle.com/models/V6NiZCzlS/';

function setup() {
  createCanvas(windowWidth, windowHeight);

  catY = height + 110;

  initializeModel();
}

async function initializeModel() {
  try {
    await tf.setBackend('webgl');
    await tf.ready();

    model = await tmImage.load(
      modelURL + 'model.json',
      modelURL + 'metadata.json'
    );

    console.log('Model loaded');
    console.log(model.getClassLabels());

    loadingStatus = 'Starting camera...';

    webcam = new tmImage.Webcam(400, 400, true);

    await webcam.setup();
    await webcam.play();

    ready = true;

    predictGesture();

  } catch (error) {
    console.error(error);
    loadingStatus = error.message;
  }
}

async function predictGesture() {
  if (!ready) {
    return;
  }

  try {
    webcam.update();

    predictions = await model.predict(webcam.canvas);

    let best = predictions.reduce((a, b) => {
      return a.probability > b.probability ? a : b;
    });

    confidence = best.probability;

    let threshold = neutralThreshold;

    if (best.className === 'Point') {
      threshold = pointThreshold;
    }

    if (best.className === 'ScissorsOpen') {
      threshold = scissorsThreshold;
    }

    if (confidence >= threshold) {
      if (candidate === best.className) {
        candidateCount++;
      } else {
        candidate = best.className;
        candidateCount = 1;
      }

      if (candidateCount >= 2) {
        gesture = candidate;
      }

    } else {
      candidateCount = 0;
    }

  } catch (error) {
    console.error(error);
  }

  setTimeout(predictGesture, 100);
}

function draw() {
  background('#101b30');

  let catScale = min(width / 340, height / 260);

  catScale = constrain(catScale, 0.5, 3);

  let targetY;

  if (gesture === 'Neutral') {
    targetY = height + 65 * catScale;
  } else {
    targetY = height * 0.65;
  }

  catY = lerp(catY, targetY, 0.09);

  push();

  translate(width / 2, catY);
  scale(catScale);

  if (gesture === 'ScissorsOpen') {
    translate(sin(frameCount * 0.9) * 1.8, 0);
  }

  drawCat();

  pop();

  drawInstructions();

  if (showDebug && ready) {
    drawDebug();
  }
}

function drawCat() {
  drawEar(-1);
  drawEar(1);

  stroke('#C5A48E');
  strokeWeight(2);
  fill('#EAD2B9');

  ellipse(0, 0, 152, 120);

  if (gesture === 'ScissorsOpen') {
    drawAngryFace();
  } else {
    drawNormalFace();
  }

  noStroke();
  fill('#B97E7D');

  triangle(-4, 5, 4, 5, 0, 9);

  fill(230, 166, 173, 180);

  ellipse(-47, 12, 22, 10);
  ellipse(47, 12, 22, 10);

  stroke('#C5A48E');
  strokeWeight(1.5);
  strokeCap(ROUND);

  line(-57, 10, -83, 4);
  line(-57, 20, -83, 23);

  line(57, 10, 83, 4);
  line(57, 20, 83, 23);
}

function drawEar(side) {
  push();

  scale(side, 1);

  translate(-48, -45);

  if (gesture === 'Neutral') {
    let twitch = pow(
      max(0, sin(frameCount * 0.045)),
      18
    );

    rotate(twitch * 0.12);
  }

  stroke('#C5A48E');
  strokeWeight(2);
  strokeJoin(ROUND);

  fill('#EAD2B9');

  beginShape();

  vertex(-17, 25);
  vertex(-19, -43);

  quadraticVertex(-19, -51, -11, -46);

  vertex(30, -10);

  endShape(CLOSE);

  noStroke();
  fill('#E6A6AD');

  triangle(
    -8, -3,
    -9, -32,
    15, -8
  );

  pop();
}

function drawNormalFace() {
  noStroke();
  fill('#59463F');

  ellipse(-30, -8, 10, 18);
  ellipse(30, -8, 10, 18);

  noFill();
  stroke('#59463F');
  strokeWeight(3);
  strokeCap(ROUND);

  beginShape();

  vertex(-12, 15);
  quadraticVertex(-6, 23, 0, 15);
  quadraticVertex(6, 23, 12, 15);

  endShape();
}

function drawAngryFace() {
  stroke('#493C39');
  strokeWeight(4.5);
  strokeCap(ROUND);

  line(-49, -29, -13, -14);
  line(49, -29, 13, -14);

  line(-44, -8, -20, -5);
  line(44, -8, 20, -5);

  strokeWeight(2);
  fill('#503238');

  beginShape();

  vertex(-32, 13);

  quadraticVertex(0, -2, 32, 13);
  quadraticVertex(36, 49, 0, 51);
  quadraticVertex(-36, 49, -32, 13);

  endShape(CLOSE);

  noStroke();
  fill('#FFF7E8');

  triangle(-24, 11, -14, 27, -7, 8);
  triangle(24, 11, 14, 27, 7, 8);

  fill('#E999A6');

  ellipse(0, 41, 34, 16);

  drawAngerSymbol();
}

function drawAngerSymbol() {
  push();

  translate(96, -67);

  let pulse = 1 + sin(frameCount * 0.15) * 0.08;

  scale(pulse);

  noFill();
  stroke('#E78B91');
  strokeWeight(3.5);
  strokeCap(ROUND);

  beginShape();
  vertex(-15, -10);
  quadraticVertex(-4, -10, -4, -21);
  endShape();

  beginShape();
  vertex(6, -21);
  quadraticVertex(6, -10, 17, -10);
  endShape();

  beginShape();
  vertex(-15, 0);
  quadraticVertex(-4, 0, -4, 11);
  endShape();

  beginShape();
  vertex(6, 11);
  quadraticVertex(6, 0, 17, 0);
  endShape();

  pop();
}

function drawInstructions() {
  push();

  noStroke();
  fill(220, 228, 239, 200);

  textAlign(LEFT, TOP);
  textSize(15);

  text('Show one or two fingers', 25, 25);

textSize(12);
fill(220, 228, 239, 140);

text('Press D to show or hide camera preview', 25, 50);

  if (!ready) {
    textSize(12);
    fill('#FAD391');
    text(loadingStatus, 25, 75);
  }

  pop();
}

function drawDebug() {
  push();

  let previewSize = 180;
  let x = width - previewSize - 25;
  let y = 25;

  drawingContext.drawImage(
    webcam.canvas,
    x,
    y,
    previewSize,
    previewSize
  );

  noStroke();
  fill('#EAD2B9');
  textSize(13);
  textAlign(LEFT, TOP);

  predictions.forEach((p, i) => {
    text(
      p.className + ': ' +
      round(p.probability * 100) + '%',
      x,
      y + 195 + i * 22
    );
  });

  text(
    'Active: ' + gesture,
    x,
    y + 270
  );

  pop();
}

function keyPressed() {
  if (key === 'd' || key === 'D') {
    showDebug = !showDebug;
  }

  if (key === 's' || key === 'S') {
    saveCanvas('dont-annoy-the-cat', 'png');
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
