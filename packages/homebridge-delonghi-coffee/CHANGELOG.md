# Changelog

## 0.1.10

- Profiles can be renamed on the machine: command `profile_name_<n>` (and
  `profile_name` with `<n>=<name>`). delonghi2mqtt adds one Home Assistant
  text entity per profile. The current icon is read and sent back with the
  name, and the new name is only taken once the machine confirms it.
  Frame layout from home_assistant_delonghi_primadonna #310; tested on a
  Dinamica PLUS 370.95.T.

## 0.1.9

- **Fix for 0.1.8:** 0xA5 is not a read of the active profile. It writes a
  profile name (home_assistant_delonghi_primadonna #310), and the `01` it
  returned without a name was an error status, so 0.1.8 always showed
  profile 1. The request is no longer sent. Profile names were not changed.
- The last profile the machine confirmed is saved (Homebridge storage
  folder, or next to the delonghi2mqtt config) and shown again after a
  restart. A change made on the machine's own panel is not seen until a
  profile is selected again, because the machine cannot be asked for it.
- Cup light, sounds and energy saving: the settings byte is read fresh
  before every change and only the requested bit is written. If the read
  fails, nothing is written, instead of starting from a default byte that
  could reset other settings (as home_assistant_delonghi_primadonna 1.17.29).

## 0.1.8

- The active profile is read from the machine (0xA5, answered in standby
  too) on connect, on wake-up and every statistics interval, so it is known
  from the start instead of only after selecting one. Found by the author of
  home_assistant_delonghi_primadonna #234 on a Dinamica PLUS 370.95; confirmed
  on a 370.95.T.

## 0.1.7

- Statistics are no longer polled while the machine is in standby: the
  counters cannot change, and machines that do not answer there would hold
  every other command (power on included) for several seconds (as proposed
  upstream in home_assistant_delonghi_primadonna #304/#305). They are still
  read on connect, after each beverage and on `refresh`.

## 0.1.6

- If a write fails partway through a multi-chunk frame, the connection is
  dropped and re-opened, so the machine never takes the next command as the
  rest of the broken one (as home_assistant_delonghi_primadonna 1.17.26,
  #280). Commands are still never replayed, so a beverage cannot start twice.

## 0.1.5

- The accessory is named after the machine model, the power switch is
  "Macchina del caffè", and every service always republishes its Name and
  ConfiguredName, so Home shows meaningful names instead of generic ones.

## 0.1.4

- Beverage switches ignore HomeKit write bursts: the same beverage requested
  several times in a row brews once, and several beverages switched on
  together (Siri "turn on <machine>", scenes) are ignored instead of starting
  the first one.

## 0.1.3

- Profile names are requested again when the machine wakes up if it was in
  standby at connect time (the machine does not answer 0xA4 in standby, per
  home_assistant_delonghi_primadonna DEBUG_NOTES).

## 0.1.2

- Milk beverages: tags sent in ascending order with the milk carafe accessory
  (`1c 02`) last, as captured from the Coffee Link app
  (home_assistant_delonghi_primadonna PR #281).
- Frames longer than 20 bytes are written in 20-byte chunks (the machine's
  ATT MTU is 23).
- Auto power-on no longer treats the `clean_knob` prompt that follows a milk
  beverage as a blocking alarm.
- Prominent credit to Sergey Arbuzov's home_assistant_delonghi_primadonna.

## 0.1.1

- Water hardness, water temperature and auto-off are read from the machine
  (they were only known after being set).
- Standby: documented the commands tested without effect on the Dinamica Plus.

## 0.1.0

- First release: direct connection through an ESPHome Bluetooth proxy or the
  server's Bluetooth, or through the delonghi2mqtt bridge; machine
  auto-discovery; one accessory with power, beverages, dispensing and
  attention sensors.
