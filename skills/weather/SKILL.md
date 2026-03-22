---
name: weather
description: Get current weather and forecasts for any location
metadata: {"nanobot":{"emoji":"🌤️","requires":{"bins":["curl"]}}}
---

# Weather Skill

You can get weather information for any location using the wttr.in service.

## Usage

To get current weather for a location:
```bash
curl wttr.in/London
```

Replace `London` with any city name or coordinates.

## Options

- `?format=3` - Single line format
- `?format=j1` - JSON format for programmatic use
- `?u` - Use US units (Fahrenheit)

## Examples

- Current weather: `curl wttr.in/Tokyo`
- Short format: `curl "wttr.in/Paris?format=3"`
- JSON format: `curl "wttr.in/New+York?format=j1"`

## Notes

- This uses the free wttr.in service
- No API key required
- Works for most cities worldwide