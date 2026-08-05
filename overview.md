# AI Product Engineer Assignment - System Design & Implementation Plan

## 1. Project Overview

The goal of this project is to build an automated electricity fault detection and localization system for a power distribution network.

The current problem:

- A fault occurs in a low-tension distribution line.
- Customers report outages manually.
- The control room spends around two hours identifying the exact faulty span.
- The objective is to reduce this identification time to less than two minutes.

The system should automatically:

1. Receive pole telemetry.
2. Detect power outages.
3. Localize the faulty span or asset.
4. Group multiple affected poles into a single incident.
5. Create and manage tickets.
6. Verify restoration automatically using telemetry.
7. Provide an operator dashboard.

---

# 2. Technology Stack Decision

## Frontend

- React.js
- Tailwind CSS
- React Query / Zustand for state management
- WebSocket client for real-time updates
- Map visualization library (Leaflet recommended)

## Backend

- Node.js
- Express.js
- Socket.IO
- MongoDB with Mongoose

## Deployment

- Docker
- Docker Compose

---

# 3. High Level System Architecture

            Fault Simulator
                  |
                  |
          POST /telemetry
                  |
                  |
          Telemetry API
                  |
                  |
      ------------------------
      |                      |
      v                      v
MongoDB Storage        Localization Engine
                              |
                              |
                         Ticket Service
                              |
                              |
                         WebSocket
                              |
                              |
                     Operator Dashboard

                     

## Important Architecture Decisions

### Decision 1: Devices communicate through HTTP, not WebSocket

The assignment specifies that pole devices push telemetry through an HTTPS endpoint.

Therefore:

Device/Simulator:
POST /telemetry


Backend:


Receives telemetry
Processes fault detection
Updates database


WebSocket is only used for:


Backend ---> Frontend


to provide real-time dashboard updates.

---

# 4. Database Design

MongoDB is selected because:

- Network data is hierarchical.
- Documents can naturally represent poles and transformers.
- Flexible schema helps with incomplete topology information.

---

# Collections


## Transformer Collection

Stores distribution transformer information.


Example:

```js
{
    dt_id: "D-0112",
    feeder_id: "F-07-03",
    location: {
        lat: 12.967801,
        lon: 77.595120
    },
    capacity_kva: 250,
    households_served: 318
}
Pole Collection

Each pole is stored separately.

Reason:

Telemetry arrives per pole.

Updating one pole should not require rewriting an entire transformer document.

Example:

{
    pole_id: "P-024431",

    dt_id: "D-0112",

    location:{
        lat:12.968214,
        lon:77.594612
    },

    parent_pole:"P-024430",

    children:[
        "P-024432"
    ],

    energized:true,

    last_update:"timestamp"
}

For transformers where topology is missing:

parent-child relationships will be inferred geometrically.
confidence of inference will be stored.
Device Collection

Stores telemetry device information.

Example:

{
    device_id:"KSPDB-SD07-D0112-4431",

    pole_id:"P-024431",

    firmware:"1.4.2",

    battery_mv:3480,

    rssi:-91,

    lastHeartbeat:"timestamp",

    status:"online"
}
Telemetry Collection

Stores incoming events.

Purpose:

debugging
replay
duplicate detection
testing

Example:

{
    device_id:"",
    pole_id:"",
    event:"power_lost",
    energized:false,
    sequence:88213,
    timestamp:"",
    receivedAt:""
}
Ticket Collection

Example:

{
    ticketId:"TICKET-001",

    dt_id:"D-0112",

    boundary:{
        from:"P-024431",
        to:"P-024432"
    },

    affectedPoles:[
        "P3",
        "P4",
        "P5"
    ],

    affectedAreas:[
        "Ward-084"
    ],

    confidence:87,

    status:
    "detected",

    createdAt:"",
    updatedAt:""
}
Scheduled Outage Collection

Scheduled outages are stored separately.

Reason:

They are external events and should not be mixed with transformer data.

Example:

{
    id:"SO-001",

    scope:"feeder",

    target_id:"F-07-03",

    start:"",

    end:"",

    reason:"Maintenance"
}
5. Telemetry Processing Pipeline

Whenever telemetry arrives:

Telemetry Received

        |
        v

Validate Payload

        |
        v

Check Duplicate using device_id + sequence

        |
        v

Handle Timestamp Issues

        |
        v

Update Pole State

        |
        v

Run Fault Detection

        |
        v

Create / Update Ticket

        |
        v

Notify Dashboard
6. Fault Localization Algorithm
Input

The algorithm receives:

Pole states

Example:

P1 -> LIVE
P2 -> LIVE
P3 -> DARK
P4 -> DARK
Network topology

Example:

DT
 |
 P1
 |
 P2
 |
 P3
 |
 P4
Recent telemetry events
Output

The algorithm returns:

{
    faultType:"span",

    boundary:{
        from:"P2",
        to:"P3"
    },

    coordinates:{
        lat:"",
        lon:""
    },

    pincode:"560078",

    affectedPoles:2,

    confidence:90
}
7. Fault Detection Logic
Span Fault

A span fault creates a live/dark boundary.

Example:

DT

P1 LIVE

P2 LIVE

P3 DARK

P4 DARK

Fault:

P2 ---- P3

Reason:

Everything before the fault remains energized.

Everything after the fault becomes dark.

8. Ticket Creation Rules

A ticket is automatically created.

Humans do not create the initial outage ticket.

The simulator behaves like real devices.

Flow:

Simulator
   |
Telemetry
   |
Localization
   |
Automatic Ticket Creation
Ticket Creation

A ticket is created when:

A valid outage pattern is detected.
System waits for a debounce period (10 seconds).
No contradictory telemetry is received.
9. Ticket Update Rules

An incoming outage updates an existing ticket if:

Conditions:

Same DT

AND

Same inferred fault boundary

OR

Overlapping downstream affected poles

AND

Within debounce time window

Otherwise:

Create a new ticket.

10. Ticket Merge Rules

Two incidents are merged only when:

Same DT

AND

Same outage cluster

AND

Same boundary

AND

Close in time

Same DT alone is not enough.

Reason:

A transformer can have multiple independent branch failures.

11. Handling Missing Topology

Around 60% transformers do not have:

parent_pole_id
seq_on_line

Solution:

First choice

Infer topology using:

geographic distance
transformer location
pole coordinates
If confidence is low

Do not pretend exact localization.

Return:

Possible fault region

OR

Transformer level fault

The UI should clearly show:

Topology inferred

Confidence reduced
12. Dead Sensor Detection

A missing heartbeat does not automatically mean outage.

Rules:

Case 1

Heartbeat missing.

Check neighbors.

If:

Parent LIVE

Children LIVE

Only this pole missing

Then:

Sensor offline

Reason:

A real electrical fault would affect downstream poles.

Case 2

Multiple downstream poles lose power.

Then:

Possible electrical fault
13. Confidence Calculation

Confidence is explainable, not ML-based.

Example:

Increase confidence:

Condition	Score
Known topology	+25
Clear live-dark boundary	+25
Complete downstream outage	+20
Multiple confirming messages	+15

Decrease confidence:

Condition	Score
Inferred topology	-10
Missing sensors	-15
Scheduled outage overlap	-25
Sensor inconsistency	-20

Final confidence:

0 - 100
14. Restoration Verification

A ticket cannot be closed manually.

Verification happens through telemetry.

Example:

Before repair:

P1 LIVE

P2 LIVE

P3 DARK

P4 DARK

After repair:

P1 LIVE

P2 LIVE

P3 LIVE

P4 LIVE

System verifies:

affected area restored
no remaining live/dark boundary
enough telemetry confirms recovery

Then:

Resolved

↓

Verified

↓

Closed
15. Simulator Design

Simulator does not create tickets.

It only creates telemetry.

Supported simulations:

Span Fault

Generates:

power_lost

for downstream poles.

Transformer Fault

All poles under DT become dark.

Feeder Fault

All DTs under feeder become dark.

Noise Simulation

Simulator should also create:

duplicate messages
delayed messages
out-of-order messages
missing power_lost events
firmware 1.2 behavior
dead devices
16. Frontend Dashboard

Operator should immediately see:

Incident List

Shows:

ticket id
location
severity
confidence
affected households
status
Map View

Shows:

transformer
affected poles
estimated fault boundary
Ticket Details

Shows:

reasoning
confidence factors
restoration status
17. Testing Strategy

Focus testing on localization.

Important tests:

Test 1

Known topology:

P1-P2-P3-P4

Fault P2-P3

Expected:

Boundary P2-P3
Test 2

Multiple faults:

Expected:

Two tickets
Test 3

Dead sensor:

Expected:

No outage ticket
Test 4

Restoration:

Expected:

Automatic verification
Implementation Priority
Generate synthetic network
Create MongoDB models
Build telemetry ingestion
Implement localization engine
Implement ticket workflow
Build simulator
Build dashboard
Add WebSocket updates
Add AI feature
Dockerize
Deploy
Write documentation
Final Design Principle

The system should prioritize:

Correct localization
Low false positives
Explainable decisions
Honest confidence reporting

The goal is not to build the most complex AI system.

The goal is to build a trustworthy control-room assistant.