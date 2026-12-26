# 🚑 Golden Minute 
### Hybrid IoT-Based Accident Detection and Emergency Response System

**Team 404 THINKERS**

Golden Minute  is a hybrid IoT-based road safety solution designed to bridge the gap between accident detection and emergency medical assistance. It connects vehicle-based crash detection, a mobile application, a centralized emergency control center and hospital dashboards through a unified platform.

The system aims to reduce emergency response delays through automatic crash alerts, manual SOS reporting, GPS-based location sharing, hospital availability confirmation and shortest-road-route identification.

---

## 🎯 Problem Statement

During road accidents, delays in reporting, inaccurate location information, fragmented communication and uncertainty about hospital availability can affect emergency medical response.

Existing accident-reporting solutions may notify emergency contacts without providing an integrated workflow for control center monitoring, hospital confirmation and ambulance coordination.

Golden Minute 2.0 addresses these challenges through a connected emergency response ecosystem.

---

## 💡 Our Solution

Golden Minute  provides two emergency reporting methods:

- **Automatic Crash Detection:** ESP32 and MPU6050 detect possible accident impacts and trigger an emergency alert.
- **Manual SOS:** Users can trigger an emergency request through the connected mobile application.

The mobile application receives or generates the emergency alert, obtains GPS coordinates and forwards the information to the Central Control Center.

The control center coordinates with nearby hospitals, receives their availability responses and uses Dijkstra's algorithm to identify the shortest road-distance route to an accepting hospital.

---

## ⭐ Key Features

- Automatic accident detection using IoT sensors.
- Manual SOS through a connected mobile application.
- GPS-based accident location sharing.
- Centralized emergency monitoring.
- Real-time communication between control center and hospital dashboards.
- Hospital availability confirmation through Accept/Reject responses.
- Dijkstra-based shortest-road-route calculation.
- Ambulance coordination support.
- Centralized accident records and emergency status tracking.
- Expandable architecture for multiple roads, hospitals and emergency control centers.

---

## 🏗️ System Architecture

The system consists of six major components:

### 1. Vehicle Device
- ESP32 microcontroller.
- MPU6050 accelerometer and gyroscope.
- Detects possible accident impacts.
- Generates crash alerts for the connected mobile application.

### 2. Mobile Application
- Receives automatic crash alerts.
- Provides manual SOS functionality.
- Obtains GPS coordinates.
- Transmits emergency details to the central backend through the internet.

### 3. Central Control Center
- Receives and records emergency requests.
- Displays accident locations and incident details.
- Sends emergency requests to hospitals.
- Monitors hospital responses and emergency status.

### 4. Hospital Dashboard
- Receives incoming emergency requests.
- Checks bed and ambulance availability.
- Provides Accept/Reject responses.
- Updates the control center through real-time communication.

### 5. Dijkstra Shortest-Path Engine
- Uses accident and hospital location information.
- Represents the road network as a weighted graph.
- Identifies the shortest road-distance route.
- Considers hospitals that have accepted the emergency request.

### 6. Ambulance Coordination
- Displays the selected hospital and route.
- Supports ambulance dispatch coordination.
- Helps connect accident locations with confirmed medical facilities.

---

## 🔄 Working Process

1. **Emergency Trigger:** An accident is detected through ESP32 + MPU6050, or the user manually activates SOS through the mobile application.
2. **Alert Transmission:** The mobile application obtains GPS coordinates and forwards the emergency information.
3. **Central Monitoring:** The Flask backend receives and records the emergency request.
4. **Hospital Communication:** Nearby hospitals receive emergency requests and respond with Accept or Reject.
5. **Route Calculation:** Dijkstra's algorithm identifies the shortest road-distance route to an accepting hospital.
6. **Emergency Coordination:** The control center displays the confirmed hospital and selected route for ambulance coordination.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| HTML | Web page structure |
| CSS | User interface styling |
| JavaScript | Frontend interactions |
| Python Flask | Backend development |
| Flask-SocketIO / Socket.IO | Real-time communication |
| SQLite | Emergency data storage |
| ESP32 | IoT microcontroller |
| MPU6050 | Acceleration and motion sensing |
| GPS | Accident location identification |
| Dijkstra's Algorithm | Shortest-road-path calculation |

---

## 📊 Current Development Status

### Built and Demonstrated
- Central Control Center web dashboard.
- Hospital dashboard.
- Emergency request management.
- Live Accept/Reject synchronization.
- SQLite-based data persistence.
- Vehicle emergency reporting interface.
- Flask-based backend integration.

### Planned / Under Development
- Mobile application integration.
- Automatic crash alert transmission from ESP32 to the mobile application.
- App-based manual SOS and GPS sharing.
- Complete device-to-control-center communication.
- Dijkstra-based shortest-road-route implementation.
- Hardware integration and controlled pilot testing.

---

## 🚀 Roadmap

### Phase 1 – Application Integration
Connect the mobile application with the Flask backend for automatic crash alerts, manual SOS and GPS transmission.

### Phase 2 – Emergency Coordination
Integrate Central Control Center and Hospital Dashboards with real-time emergency requests and Accept/Reject responses.

### Phase 3 – Hardware Integration
Connect and test ESP32 + MPU6050 for automatic accident detection and mobile application communication.

### Phase 4 – Pilot & Routing
Implement Dijkstra's shortest-path algorithm and validate GPS-based routing, hospital coordination and ambulance response through controlled pilot testing.

---

## 📈 Scalability

- **Multi-Accident Management:** Handle multiple accident alerts occurring simultaneously across different road locations.
- **Concurrent User Access:** Support multiple vehicle users, hospitals and control center operators.
- **Real-Time Processing:** Independently track accident locations, emergency status and response progress.
- **Multi-Hospital Coordination:** Connect multiple hospitals and manage emergency requests.
- **Shortest-Route Optimization:** Calculate suitable shortest routes for multiple emergency cases.
- **District-Level Expansion:** Extend the platform across multiple roads, hospitals and emergency control centers.
- **Statewide Expansion:** Connect district-level emergency networks through a centralized platform.
- **Future Capacity Enhancement:** Expand infrastructure to support increasing users, accident requests and hospital connections.

---

## 🌍 Expected Impact

- Reduce delays in accident reporting.
- Improve accuracy of emergency location sharing.
- Establish coordinated communication between hospitals and control centers.
- Reduce uncertainty about hospital availability.
- Support efficient ambulance route identification.
- Improve coordination throughout the emergency response process.

---

## 👥 Team

**Team Name:** 404 THINKERS

**Project:** Golden Minute 

**Domain:** Road Safety | Internet of Things | Emergency Response | Web Development

---

## 📌 Project Vision

**From Crash Detection to Confirmed Care.**

Golden Minute 2.0 aims to create a connected emergency response ecosystem where accident alerts, location sharing, hospital readiness and ambulance coordination work together to support faster medical assistance.