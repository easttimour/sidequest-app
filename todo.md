# WanderBlind — Mystery Navigation App TODO

## Phase 2: DB Schema & Server Routes
- [x] Add `journeys` table to drizzle schema (stores user journey preferences, state, route segments)
- [x] Run drizzle migration and apply SQL
- [x] Add tRPC router: `journey.create` — create journey with preferences, call AI + Places API
- [x] Add tRPC router: `journey.getSegment` — return current 5% segment (no destination leak)
- [x] Add tRPC router: `journey.unlockNext` — unlock next segment when user is within 100-200m of waypoint
- [x] Add tRPC router: `journey.complete` — mark journey as done and reveal destination name

## Phase 3: Onboarding Flow
- [x] Create `Onboarding.tsx` page with step-based wizard UI
- [x] Step 1: Travel mode selection (on foot, public transport, car) — animated card selection
- [x] Step 2: Distance selection (5, 10, 50, 100 km, or "surprise me") — animated card selection
- [x] Step 3: Interests selection (water, nature/parks, urban, culture, food) — multi-select chips
- [x] Step 4: Limitations selection (no stairs, no paid places, no limitations) — multi-select chips
- [x] Step 5: GPS location acquisition screen with animated pulse
- [x] Smooth animated transitions between onboarding steps
- [x] Register `/onboarding` route in App.tsx

## Phase 4: AI Destination Selection & Route Engine
- [x] Server: Use Google Places Nearby Search to find candidate places matching interests + radius
- [x] Server: Use LLM to pick best destination from candidates (never expose name/address to client)
- [x] Server: Use Google Directions API to compute full route
- [x] Server: Split full route into 5% segments (by total distance)
- [x] Server: Store segments in DB with index, never return destination info to client
- [x] Client: journey state managed in Navigation.tsx via localStorage

## Phase 5: Map Navigation Screen
- [x] Create `Navigation.tsx` page with full-screen map
- [x] Show only current 5% segment polyline on map (never full route)
- [x] Show user's current GPS position as animated dot marker
- [x] Show progress bar (X% of journey complete) — no distance/destination info
- [x] GPS proximity watch: detect when user is within 150m of segment endpoint
- [x] Auto-unlock next segment when proximity threshold is met
- [x] Animated segment reveal transition when new segment unlocks
- [x] Mystery HUD: show only "Segment X of 20" and progress — no destination hints
- [x] Register `/navigate` route in App.tsx

## Phase 6: Polish & Theming
- [x] Dark, premium theme with deep navy/charcoal palette and gold accent
- [x] Custom fonts: Playfair Display (headings) + Inter (body)
- [x] Smooth page transitions with framer-motion
- [x] Onboarding card hover/active micro-animations
- [x] Segment unlock celebration animation (pulse/glow)
- [x] Journey complete reveal screen with destination name
- [x] Mobile-first responsive layout (375px base)
- [x] Loading states and error states for all async operations
- [x] App icon / favicon (using Compass icon)

## Phase 7: Tests & Delivery
- [x] Write vitest for journey segment splitting logic
- [x] Write vitest for proximity detection math
- [x] Save checkpoint
- [x] Deliver to user


## Phase 8: Rebrand to "Side Quest" with Adventure Aesthetic
- [x] Rename app from "WanderBlind" to "Side Quest"
- [x] Update typography to Indiana Jones style (serif, worn, aged aesthetic)
- [x] Change color palette from gold to burnt orange/rust/bronze with aged paper backgrounds
- [x] Update logo and branding with adventure/expedition theme
- [x] Add philosophy messaging about enjoying the journey, not the destination
- [x] Update all copy with adventure/exploration language

## Phase 9: Map Navigation Overhaul
- [x] Change map visualization: remove polyline, show only dotted line to next waypoint
- [x] Implement single waypoint dot marker on map with pulsing glow
- [x] Auto-unlock next segment when GPS proximity detected (no manual button)
- [x] Dotted line appears similar to Google Maps walking navigation
- [x] Smooth transition when new waypoint appears

## Phase 10: Settings Panel & Segment Mystery
- [x] Add settings button (gear icon) to navigation screen header
- [x] Create settings panel with toggles:
  - [x] "Show Segment Count" toggle (default: OFF, shows "?" instead of number)
  - [x] Journey philosophy messaging in settings
- [x] Update HUD to show "Segment ? of ?" by default
- [x] When toggle is ON, show actual count "Segment 5 of 20"
- [x] Persist settings to localStorage


## Phase 11: New Onboarding Screens & Limitations
- [x] Add new limitations: steep terrain, crowded places, non-touristy
- [x] Add "Familiarity with area" screen (tourist/newcomer/local/expert)
- [x] Add "Mood/Vibe" screen to influence destination selection
- [x] Update onboarding flow to include new screens in correct order
- [x] Update server schema to store new preferences

## Phase 12: API Cost Tracking & Monetization
- [ ] Document API costs per request (Google Places, LLM, Directions)
- [ ] Add cost calculation to journey creation
- [ ] Store cost metadata in journey record
- [ ] Design monetization model (subscription, pay-per-quest, freemium, ads)
- [ ] Add cost display to admin/owner dashboard

## Phase 13: Quest Rating System
- [ ] Add rating screen at journey completion (before destination reveal)
- [ ] Collect star rating (1-5) and optional comment
- [ ] Store ratings in database
- [ ] Add ratings display/analytics to journey history
