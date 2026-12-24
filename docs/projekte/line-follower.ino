/*
  AlphaBot2 - Line follower with Adaptive Stepwise C-Shape Obstacle Avoidance

  Flow:
    1. Power on  -> OLED: "Press to calibrate"
    2. Button    -> robot spins left/right over the line (calibration, ~10 s)
    3. OLED shows "Calibration done" + live line-position bar -> "Press to start"
    4. Button    -> robot follows the line with PID
    5. Obstacle  -> robot turns until obstacle is seen, adjusts return turn based on distance, and steps around it
    6. Button during the run -> robot stops and waits for the next start press
*/

#include <Adafruit_NeoPixel.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "TRSensors.h"
#include <Wire.h>

// ============================================================================
//  PINS
// ============================================================================
#define PWMA   6             // Left motor speed (ENA)
#define AIN2   A0            // Left motor forward
#define AIN1   A1            // Left motor backward
#define PWMB   5             // Right motor speed (ENB)
#define BIN1   A2            // Right motor forward
#define BIN2   A3            // Right motor backward
#define PIN    7             // NeoPixel LEDs
#define ECHO   2             // Ultrasonic echo
#define TRIG   3             // Ultrasonic trigger
#define NUM_SENSORS 5
#define OLED_RESET 9
#define OLED_SA0   8
#define Addr 0x20            // PCF8574 I2C address (the button is connected to it)

// ============================================================================
//  TUNING PARAMETERS
// ============================================================================
// ---------- Motor trim (straight driving) ----------
// the left motor is a bit weaker so it gets a small boost
const float LEFT_TRIM  = 1.02;
const float RIGHT_TRIM = 1.00;

// ---------- Braking ----------
const unsigned long BRAKE_MS  = 40;      
const unsigned long SETTLE_MS = 80;      

// ---------- Calibration ----------
const int CAL_SPEED = 60;                

// ---------- Line following: speed ----------
const int BASE_SPEED   = 90;             
const int START_SPEED  = 60;             
const unsigned long ACCEL_INTERVAL_MS = 30; 
const int MIN_MOTOR_SPEED = 0;           

// ---------- Line following: PID ----------
const float KP = 0.16;                   
const float KI = 0.0001;                 
const float KD = 1.7;                    
const long  INTEGRAL_LIMIT = 20000;      
const int   MAX_CORRECTION = 150;        

// ---------- Line detection ----------
const bool LINE_IS_LOW = true;
const unsigned int LINE_THRESHOLD   = 500;   
const unsigned int NO_LINE_VALUE    = 900;   
const int LINE_CONFIRM_READS = 2;            

// ---------- Obstacle detection ----------
const int  OBSTACLE_DISTANCE_CM = 8;        
const unsigned long OBSTACLE_CHECK_INTERVAL_MS = 60; 
const int  OBSTACLE_CONFIRM_COUNT = 3;       
const unsigned long ECHO_TIMEOUT_US = 5000;  

// ---------- Stepwise Obstacle Avoidance (Dimensions & Behavior) ----------
// Reference: bottle ~10 cm in diameter, robot ~15 cm in diameter
const int AVOID_DIRECTION = 1;               // 1 = pass on the right, -1 = pass on the left
const int AVOID_SPEED = 50;                  // Driving speed while going around the obstacle
const int AVOID_TURN_SPEED = 60;             // Turning speed
const int TARGET_OBSTACLE_DIST_CM = 5;       // Target distance close to the obstacle
const unsigned long AVOID_SEARCH_TIMEOUT_MS = 30000; // Maximum time allowed to find the line again

// ---------- Misc ----------
const unsigned long BUTTON_CHECK_MS = 100;   
const bool DEBUG_SERIAL = false;             
const bool DEBUG_MANEUVER = true;            

// ============================================================================
//  GLOBALS
// ============================================================================
Adafruit_SSD1306 display(OLED_RESET, OLED_SA0);
TRSensors trs = TRSensors();
Adafruit_NeoPixel RGB = Adafruit_NeoPixel(4, PIN, NEO_GRB + NEO_KHZ800);

unsigned int sensorValues[NUM_SENSORS];
unsigned int position = 2000;        // 0..4000, 2000 means the line is in the middle
int  lastProportional = 0;
long integral = 0;
int  currentSpeed = START_SPEED;
unsigned long lastRamp = 0;
unsigned long lastObstacleCheck = 0;
unsigned long lastButtonCheck = 0;
int  obstacleHits = 0;
byte lastTrigger = 0;       
int  lastTriggerDistance = 999;      

// LED colours
const uint32_t COL_BLUE   = 0x0000FF;   
const uint32_t COL_GREEN  = 0x00FF00;   
const uint32_t COL_RED    = 0xFF0000;   
const uint32_t COL_YELLOW = 0xFFA000;   

// ============================================================================
//  PROTOTYPES
// ============================================================================
void PCF8574Write(byte data);
byte PCF8574Read();
bool buttonPressed();
void waitForRelease();
void setMotors(int left, int right);
void stopMotors();
void brakeMotors();
void setLeds(uint32_t color);
void showStatus(const __FlashStringHelper* title, const __FlashStringHelper* l2, const __FlashStringHelper* l3);
void calibrateSensors();
void waitForStartWithPositionBar();
void startRun();
int  readDistanceCm();
bool obstacleAhead();
bool sensorSeesLine(unsigned int v);
bool sensorSeesNoLine(unsigned int v);
bool lineSeen();
void resetPID();
void lineFollowStep();
bool avoidObstacleStepwise();
bool failManoeuvre(const __FlashStringHelper* reason);
void recoverAfterFailure();
void turnMs(int dir, unsigned long ms);

// ============================================================================
//  SETUP
// ============================================================================
void setup() {
  Serial.begin(115200);
  Wire.begin();

  pinMode(PWMA, OUTPUT);
  pinMode(AIN1, OUTPUT);
  pinMode(AIN2, OUTPUT);
  pinMode(PWMB, OUTPUT);
  pinMode(BIN1, OUTPUT);
  pinMode(BIN2, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(TRIG, OUTPUT);
  stopMotors();

  RGB.begin();
  RGB.setBrightness(60);             
  setLeds(COL_BLUE);

  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);

  showStatus(F("AlphaBot2"), F("Line + Obstacle"), F("Press to CALIBRATE"));
  while (!buttonPressed()) { }
  waitForRelease();

  calibrateSensors();

  waitForStartWithPositionBar();
  waitForRelease();

  startRun();
}

// ============================================================================
//  MAIN LOOP
// ============================================================================
void loop() {
  unsigned long now = millis();

  // check the button only every 100 ms, reading I2C every loop would be too slow
  if (now - lastButtonCheck >= BUTTON_CHECK_MS) {
    lastButtonCheck = now;
    if (buttonPressed()) {
      stopMotors();
      setLeds(COL_BLUE);
      waitForRelease();
      waitForStartWithPositionBar();
      waitForRelease();
      startRun();
      return;
    }
  }

  if (now - lastObstacleCheck >= OBSTACLE_CHECK_INTERVAL_MS) {
    lastObstacleCheck = now;
    if (obstacleAhead()) {
      obstacleHits++;
      // the obstacle has to be seen a few times in a row, otherwise one bad reading would stop the robot
      if (obstacleHits >= OBSTACLE_CONFIRM_COUNT) {
        obstacleHits = 0;
        bool ok = avoidObstacleStepwise();
        if (!ok) {                   
          recoverAfterFailure();
          return;
        }
        // after avoiding, start the PID again from a clean state
        resetPID();
        currentSpeed = START_SPEED;
        lastRamp = millis();
        lastObstacleCheck = millis();
        showStatus(F("AlphaBot2"), F("Following line"), F("Button = stop"));
        setLeds(COL_GREEN);
        return;
      }
    } else {
      obstacleHits = 0;
    }
  }

  lineFollowStep();
}

// ============================================================================
//  LINE FOLLOWING (PID)
// ============================================================================
void lineFollowStep() {
  position = trs.readLine(sensorValues);   

  // if the three middle sensors all see white the line is lost, so stop
  if (sensorSeesNoLine(sensorValues[1]) && sensorSeesNoLine(sensorValues[2]) && sensorSeesNoLine(sensorValues[3])) {
    stopMotors();
    return;
  }

  // error = how far the line is from the middle (2000)
  int proportional = (int)position - 2000;
  int derivative   = proportional - lastProportional;
  integral += proportional;
  integral = constrain(integral, -INTEGRAL_LIMIT, INTEGRAL_LIMIT);   // anti-windup
  lastProportional = proportional;

  float correction = KP * proportional + KI * integral + KD * derivative;
  int diff = constrain((int)correction, -MAX_CORRECTION, MAX_CORRECTION);

  // only the wheel on the inside of the turn gets slower
  int left, right;
  if (diff < 0) { left = currentSpeed + diff; right = currentSpeed; }
  else          { left = currentSpeed;        right = currentSpeed - diff; }
  left  = max(left,  MIN_MOTOR_SPEED);
  right = max(right, MIN_MOTOR_SPEED);
  setMotors(left, right);                    

  if (DEBUG_SERIAL) {
    for (int i = 0; i < NUM_SENSORS; i++) { Serial.print(sensorValues[i]); Serial.print('\t'); }
    Serial.print("pos="); Serial.print(position);
    Serial.print("\tdiff="); Serial.println(diff);
  }
}

void resetPID() {
  integral = 0;
  position = trs.readLine(sensorValues);
  lastProportional = (int)position - 2000;
}

void startRun() {
  showStatus(F("AlphaBot2"), F("GO!"), F(""));
  setLeds(COL_GREEN);
  delay(500);
  resetPID();
  currentSpeed = START_SPEED;
  obstacleHits = 0;
  lastRamp = millis();
  lastObstacleCheck = millis();
  lastButtonCheck = millis();
  showStatus(F("AlphaBot2"), F("Following line"), F("Button = stop"));
}

// ============================================================================
//  OBSTACLE DETECTION
// ============================================================================
// int readDistanceCm() {
//   digitalWrite(TRIG, LOW);
//   delayMicroseconds(2);
//   digitalWrite(TRIG, HIGH);
//   delayMicroseconds(10);
//   digitalWrite(TRIG, LOW);
//   unsigned long us = pulseIn(ECHO, HIGH, ECHO_TIMEOUT_US);
//   if (us == 0) return 999;                 
//   return (int)(us / 58);                   
// }
int readDistanceCm() {
  // take 3 samples and use the median, this filters out noise spikes and false echoes
  int d1 = singleDistanceRead();
  delay(3);
  int d2 = singleDistanceRead();
  delay(3);
  int d3 = singleDistanceRead();

  // small sorting network, after this d2 is the middle value
  if (d1 > d2) { int t = d1; d1 = d2; d2 = t; }
  if (d2 > d3) { int t = d2; d2 = d3; d3 = t; }
  if (d1 > d2) { int t = d1; d1 = d2; d2 = t; }
  
  return d2; // Return median distance
}

int singleDistanceRead() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long us = pulseIn(ECHO, HIGH, ECHO_TIMEOUT_US);
  if (us == 0) return 999;                    // timeout, nothing in range
  return (int)(us / 58);                      // echo time to cm
}

bool obstacleAhead() {
  int d = readDistanceCm();
  if (d < OBSTACLE_DISTANCE_CM) {
    lastTrigger = 1;
    lastTriggerDistance = d;
    return true;
  }
  return false;
}

// ============================================================================
//  ADAPTIVE STEPWISE OBSTACLE AVOIDANCE LOGIC
// ============================================================================
// Idea: the robot goes around the bottle in small steps. Each step it turns
// back to the bottle, measures the distance and then decides how much to turn
// away again. This repeats until the line is found on the other side.

bool avoidObstacleStepwise() {
  brakeMotors();
  setLeds(COL_RED);
  showStatus(F("AlphaBot2"), F("OBSTACLE!"), F("Adaptive Bypass"));

  if (DEBUG_MANEUVER) {
    Serial.println(F("--- ADAPTIVE STEPWISE AVOID START ---"));
  }
  delay(200);

  // 1. Initial turn away from the obstacle
  turnMs(AVOID_DIRECTION, 300);
  setMotors(AVOID_SPEED, AVOID_SPEED);
  delay(300); 
  brakeMotors();

  unsigned long startTime = millis();
  bool lineFound = false;

  // Loop: repeatedly turn, measure distance, adjust, and move forward until the line is found
  while (millis() - startTime < AVOID_SEARCH_TIMEOUT_MS) {
    
    // A) Check whether the line has been found again at the start of the loop
    trs.readLine(sensorValues);
    if (lineSeen()) {
      // read twice so a single noisy reading is not taken as the line
      delay(30);
      trs.readLine(sensorValues);
      if (lineSeen()) {
        lineFound = true;
        break; // Exit the search loop successfully
      }
    }

    // B) Turn toward the obstacle UNTIL the robot actually detects it (the bottle)
    setMotors(-AVOID_DIRECTION * AVOID_TURN_SPEED, AVOID_DIRECTION * AVOID_TURN_SPEED);
    unsigned long turnInStart = millis();
    int currentDist = 999;
    
    while (millis() - turnInStart < 1200) {   // 1.2 s limit so it can not spin forever
      currentDist = readDistanceCm();
      if (currentDist > 0 && currentDist < 20) {
        break; // Obstacle detected!
      }
      delay(15);
    }
    brakeMotors();
    delay(SETTLE_MS);

    // bottle was not really found, so use a default distance
    if (currentDist >= 15) {
      currentDist = 8; 
    }

    // C) Turn back: the return turn depends directly on the measured distance
    // close to the bottle -> longer turn (400 ms), far from it -> shorter turn (200 ms)
    int clampedDist = constrain(currentDist, 4, 25); 
    unsigned long returnTurnMs = map(clampedDist, 5, 25, 400, 200);
    turnMs(AVOID_DIRECTION, returnTurnMs);

    // D) Move forward a short distance around the obstacle
    int forwardSpeed = AVOID_SPEED;
    if (currentDist < 6) {
      forwardSpeed = AVOID_SPEED - 10;   // very close, so go slower
    }

    setMotors(forwardSpeed, forwardSpeed);
    unsigned long moveStart = millis();
    while (millis() - moveStart < 350) {
      trs.readLine(sensorValues);
      if (lineSeen()) {
        lineFound = true;
        break;
      }
      delay(20);
    }
    brakeMotors();
    delay(SETTLE_MS);

    if (lineFound) break; // Exit the search loop successfully
  }

  brakeMotors();
  delay(SETTLE_MS);

  if (!lineFound) {
    return failManoeuvre(F("Line search timeout"));
  }

  // =========================================================================
  // RE-ENTRY ALIGNMENT (Guaranteed to run whenever lineFound is true)
  // =========================================================================
  brakeMotors();
  delay(SETTLE_MS);
  
  // 1. Go a little bit further so the robot is fully over/past the line
  setMotors(AVOID_SPEED, AVOID_SPEED);
  delay(220); 
  brakeMotors();
  delay(SETTLE_MS);

  // 2. Turn using AVOID_DIRECTION with enough torque to align with track heading
  unsigned long alignStart = millis();
  int reentryTurnSpeed = 90;
  setMotors(AVOID_DIRECTION * reentryTurnSpeed, -AVOID_DIRECTION * reentryTurnSpeed);
  
  while (millis() - alignStart < 130) {
    trs.readLine(sensorValues);
    delay(10);
  }
  brakeMotors();
  delay(SETTLE_MS);
  // =========================================================================

  if (DEBUG_MANEUVER) {
    Serial.println(F("--- ADAPTIVE STEPWISE AVOID END: Line Found ---"));
  }
  return true;
}
bool failManoeuvre(const __FlashStringHelper* reason) {
  stopMotors();
  setLeds(COL_RED);
  showStatus(F("AlphaBot2"), reason, F("Button = continue"));
  if (DEBUG_MANEUVER) {
    Serial.print(F("ABORT: "));
    Serial.println(reason);
  }
  return false;
}

void recoverAfterFailure() {
  stopMotors();
  while (!buttonPressed()) { }
  waitForRelease();
  waitForStartWithPositionBar();
  waitForRelease();
  startRun();
}
void turnMs(int dir, unsigned long ms) {
  setMotors(dir * AVOID_TURN_SPEED, -dir * AVOID_TURN_SPEED);
  delay(ms);
  brakeMotors();
  delay(SETTLE_MS);
}

bool sensorSeesLine(unsigned int v) {
  return LINE_IS_LOW ? (v > LINE_THRESHOLD) : (v < LINE_THRESHOLD);
}

bool sensorSeesNoLine(unsigned int v) {
  return LINE_IS_LOW ? (v > NO_LINE_VALUE) : (v < (1000 - NO_LINE_VALUE));
}

bool lineSeen() {
  for (int i = 0; i < NUM_SENSORS; i++) {
    if (sensorSeesLine(sensorValues[i])) return true;
  }
  return false;
}

void calibrateSensors() {
  showStatus(F("AlphaBot2"), F("Calibrating..."), F("Do not touch"));
  setLeds(COL_GREEN);
  delay(500);

  // spin left, then right, then left again so every sensor sees both the line and the floor
  for (int i = 0; i < 100; i++) {          
    if (i < 25 || i >= 75) setMotors(-CAL_SPEED,  CAL_SPEED);   
    else                   setMotors( CAL_SPEED, -CAL_SPEED);   
    trs.calibrate();
  }
  stopMotors();
  setLeds(COL_BLUE);
}

void waitForStartWithPositionBar() {
  setLeds(COL_BLUE);
  while (true) {
    if (buttonPressed()) return;
    unsigned int pos = trs.readLine(sensorValues) / 200;   // 0..20, one step per character on the display
    display.clearDisplay();
    display.setTextSize(1);
    display.setTextColor(WHITE);
    display.setCursor(0, 0);
    display.println(F("Calibration done!"));
    display.setCursor(104, 0);
    display.print(sensorValues[2]);                        
    display.setCursor(0, 16);
    display.println(F("Put robot on line,"));
    display.setCursor(0, 28);
    display.println(F("press button to"));
    display.setCursor(0, 40);
    display.println(F("START"));
    display.setCursor(0, 55);
    for (int i = 0; i < 21; i++) display.print('_');
    display.setCursor(pos * 6, 55);   // 6 pixels per character
    display.print(F("**"));
    display.display();
  }
}

// multiplies the speed by the trim factor and rounds to the nearest int
static int applyTrim(int value, float trim) {
  float v = value * trim;
  return (int)(v >= 0 ? v + 0.5f : v - 0.5f);
}

// positive = forward, negative = backward
void setMotors(int left, int right) {
  left  = constrain(applyTrim(left,  LEFT_TRIM),  -255, 255);
  right = constrain(applyTrim(right, RIGHT_TRIM), -255, 255);

  if (left >= 0) { digitalWrite(AIN1, LOW);  digitalWrite(AIN2, HIGH); }
  else           { digitalWrite(AIN1, HIGH); digitalWrite(AIN2, LOW);  }
  analogWrite(PWMA, abs(left));

  if (right >= 0) { digitalWrite(BIN1, LOW);  digitalWrite(BIN2, HIGH); }
  else            { digitalWrite(BIN1, HIGH); digitalWrite(BIN2, LOW);  }
  analogWrite(PWMB, abs(right));
}

void stopMotors() {
  analogWrite(PWMA, 0);
  analogWrite(PWMB, 0);
  digitalWrite(AIN1, LOW);
  digitalWrite(AIN2, LOW);
  digitalWrite(BIN1, LOW);
  digitalWrite(BIN2, LOW);
}

// both inputs HIGH = the motor is shorted, which stops the robot faster than just cutting the power
void brakeMotors() {
  if (BRAKE_MS > 0) {
    digitalWrite(AIN1, HIGH);
    digitalWrite(AIN2, HIGH);
    digitalWrite(BIN1, HIGH);
    digitalWrite(BIN2, HIGH);
    analogWrite(PWMA, 255);
    analogWrite(PWMB, 255);
    delay(BRAKE_MS);
  }
  stopMotors();
}

void setLeds(uint32_t color) {
  for (int i = 0; i < 4; i++) RGB.setPixelColor(i, color);
  RGB.show();
}

void showStatus(const __FlashStringHelper* title, const __FlashStringHelper* l2, const __FlashStringHelper* l3) {
  display.clearDisplay();
  display.setTextColor(WHITE);
  display.setTextSize(2);
  display.setCursor(10, 0);
  display.println(title);
  display.setTextSize(1);
  display.setCursor(0, 28);
  display.println(l2);
  display.setCursor(0, 45);
  display.println(l3);
  display.display();
}

// the button is on the PCF8574 I2C expander, so it has to be read over I2C
bool buttonPressed() {
  PCF8574Write(0x1F | PCF8574Read());
  byte value = PCF8574Read() | 0xE0;
  return (value == 0xEF);
}

void waitForRelease() {
  while (buttonPressed()) { }
  delay(50);                               // debounce
}

void PCF8574Write(byte data) {
  Wire.beginTransmission(Addr);
  Wire.write(data);
  Wire.endTransmission();
}

byte PCF8574Read() {
  int data = -1;
  Wire.requestFrom(Addr, 1);
  if (Wire.available()) {
    data = Wire.read();
  }
  return data;
}
