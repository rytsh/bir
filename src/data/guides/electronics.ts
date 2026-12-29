import type { ToolGuide } from "./types.ts";

export const electronicsGuides: Record<string, ToolGuide> = {
  "555-timer": {
    title: "555 Timer Calculator – Astable, Monostable and R1/R2 Design",
    intro:
      "This calculator works out the timing of a 555 timer circuit. In astable mode it gives the frequency, duty cycle, and high and low times. In monostable mode it gives the pulse width. It can also find standard R1 and R2 values for a target frequency, and it shows a running simulation of the capacitor voltage and output.",
    steps: [
      "Choose Astable, Monostable, or Design from Frequency.",
      "Enter the parts with SI prefixes, for example 1k, 10k, and 10µ (or 10u).",
      "Turn on Bypass diode across R2 if the circuit has one or you need a duty cycle of 50% or less.",
      "In Design from Frequency, enter the frequency, duty cycle, capacitor, and E-Series, then click Open in Astable to see the result.",
    ],
    faq: [
      {
        question: "What is the formula for 555 timer frequency?",
        answer:
          "In astable mode, f = 1.44 / ((R1 + 2 × R2) × C). The output is high for 0.693 × (R1 + R2) × C and low for 0.693 × R2 × C.",
      },
      {
        question: "How do I get a 50% duty cycle from a 555 timer?",
        answer:
          "The basic circuit always stays above 50%, because the capacitor charges through R1 and R2 but discharges only through R2. Put a diode across R2 and use equal values for R1 and R2. If R2 is much larger than R1, the basic circuit also gets close to 50%.",
      },
      {
        question: "How do I calculate the 555 monostable pulse width?",
        answer:
          "Use t = 1.1 × R × C. For example, 100 kΩ and 10 µF give a pulse of about 1.1 seconds.",
      },
      {
        question: "Why is my real 555 circuit slower or faster than calculated?",
        answer:
          "Mostly because of part tolerances. Electrolytic capacitors are often ±20%. The calculator also ignores the voltage drop of the bypass diode and the delays inside the chip, which matter at high frequencies.",
      },
    ],
  },
  "battery-life": {
    title: "Battery Life Calculator – mAh, Current and Duty Cycle",
    intro:
      "This calculator estimates how long a battery will run a device. You can use one constant current or build a profile of states, such as sleep, sensor read, and radio transmit, and it works out the average current. It also takes the usable capacity and self-discharge into account.",
    steps: [
      "Click a battery preset or enter the capacity in Ah. For 2500 mAh, type 2500mAh or 2.5.",
      "Set the usable capacity and the self-discharge per month.",
      "Under Load, choose Constant and enter the average current, or choose Duty-cycle profile.",
      "In a profile, enter the current and the duration per cycle for each state. Currents are in amps, so type 5u for 5 µA or 120m for 120 mA.",
      "Read the estimated life, the average power, and the share used by each state.",
    ],
    faq: [
      {
        question: "How do I calculate battery life from mAh?",
        answer:
          "Divide the capacity in mAh by the average current in mA to get hours. A 2000 mAh battery with a 100 mA load runs for about 20 hours in theory. In practice, count on about 80% of that.",
      },
      {
        question: "How do I calculate average current for a device that sleeps?",
        answer:
          "Multiply each current by its time, add the results, and divide by the length of one cycle. For example, 120 mA for 0.1 s and 5 µA for 59.9 s give an average of about 0.2 mA.",
      },
      {
        question: "Why does my battery last less than calculated?",
        answer:
          "Batteries deliver less at high current and in the cold, and the device may switch off before the battery is empty. Voltage regulators also waste some power. Lower the usable capacity slider to allow for this.",
      },
      {
        question: "How long does a CR2032 battery last?",
        answer:
          "A CR2032 has about 225 mAh. At an average of 10 µA that is roughly 2 to 2.5 years, and at 1 mA about 9 days. It is not made for high currents, so short radio bursts can reduce the usable capacity.",
      },
    ],
  },
  "capacitor-code": {
    title: "Capacitor Code Calculator – 104, 4R7, 2A104J to pF, nF, µF",
    intro:
      "This calculator reads the code printed on small capacitors and shows the value in pF, nF, and µF. It also understands tolerance letters and EIA voltage codes. In the other direction, it turns a capacitance into its 3-digit code. Tables list common values, tolerance letters, and voltage codes.",
    steps: [
      "Type the marking under Code → Value, for example 104, 104K, 4R7, 2n2, or 2A104J.",
      "Read the value, tolerance, and voltage. Click a unit box to copy that number.",
      "To find a code, type a value such as 100n or 4.7u under Value → Code.",
      "Click a row in Common Values to load it.",
    ],
    faq: [
      {
        question: "What is the value of a 104 capacitor?",
        answer:
          "104 means 10 followed by 4 zeros in picofarads: 100,000 pF, which is 100 nF or 0.1 µF. It is the most common decoupling capacitor.",
      },
      {
        question: "How do I read a 3-digit capacitor code?",
        answer:
          "The first two digits are the value and the third is the number of zeros, in picofarads. So 472 is 4,700 pF or 4.7 nF. An R marks a decimal point: 4R7 is 4.7 pF.",
      },
      {
        question: "What do the letters J, K, and M mean on a capacitor?",
        answer:
          "They give the tolerance: J is ±5%, K is ±10%, and M is ±20%. For example, 104K is 100 nF ±10%.",
      },
      {
        question: "What does 2A104J mean?",
        answer: "2A is the voltage code for 100 V, 104 is 100 nF, and J is a tolerance of ±5%.",
      },
    ],
  },
  "rc-filter": {
    title: "RC, RL and LC Filter Calculator – Cutoff Frequency",
    intro:
      "This calculator finds the cutoff frequency of RC, RL, and LC filters, both low-pass and high-pass. It can also work backwards and find the resistor, capacitor, or inductor for a target frequency, with the nearest standard value for resistors and capacitors. A plot shows the magnitude response, and a table lists gain and phase at several frequencies.",
    steps: [
      "Choose RC, RL, or LC, and Low-pass or High-pass.",
      "To get the frequency, choose Find fc and enter the parts, for example 10k and 10n.",
      "To get a part value, choose Find component, enter the Target fc, and pick what to solve for and the E-Series.",
      "Check the plot and the table to see how much the filter reduces other frequencies.",
    ],
    faq: [
      {
        question: "What is the formula for RC filter cutoff frequency?",
        answer:
          "fc = 1 / (2π × R × C). With 10 kΩ and 10 nF the cutoff is about 1.59 kHz. The formula is the same for low-pass and high-pass filters.",
      },
      {
        question: "What does the −3 dB point mean?",
        answer:
          "It is the frequency where the output voltage falls to about 70.7% of the input, which is half the power. This point is called the cutoff frequency of a first-order filter.",
      },
      {
        question: "What is the difference between an RC low-pass and high-pass filter?",
        answer:
          "They use the same two parts in swapped positions. If you take the output across the capacitor, low frequencies pass. If you take it across the resistor, high frequencies pass.",
      },
      {
        question: "Why does my LC filter have a peak that the plot does not show?",
        answer:
          "The LC plot assumes Q ≈ 0.707, which has no peak. A real LC filter depends on its load and source resistance, and with a high Q it peaks near the resonant frequency. The calculator does not include the load for any filter type.",
      },
    ],
  },
  "led-resistor": {
    title: "LED Resistor Calculator – Single, Series and Parallel LEDs",
    intro:
      "This calculator finds the resistor you need to limit the current through an LED. It works for one LED, LEDs in series, and parallel LEDs with one resistor each. It picks the next higher standard value, shows the real current with that value, and suggests a power rating for the resistor.",
    steps: [
      "Choose an LED Type to fill in a typical forward voltage and current, or enter the values from the datasheet.",
      "Enter the Supply Voltage. Current is in amps, so type 20m for 20 mA.",
      "Set the number of LEDs and choose Series or Parallel (1 resistor each).",
      "Choose the resistor series, such as E12 or E24, and read the standard value and its rating.",
    ],
    faq: [
      {
        question: "What resistor do I need for an LED on 5V?",
        answer:
          "For a red LED with 2.0 V and 20 mA, (5 − 2) / 0.02 = 150 Ω. For a blue or white LED with 3.2 V, it is 90 Ω, so use 100 Ω. A higher value such as 330 Ω is also fine and makes the LED a little dimmer.",
      },
      {
        question: "What is the formula for an LED resistor?",
        answer:
          "R = (supply voltage − LED forward voltage) / LED current. For LEDs in series, add up their forward voltages first.",
      },
      {
        question: "Can parallel LEDs share one resistor?",
        answer:
          "It is better not to. Small differences in forward voltage make one LED take more current than the others. Give each LED its own resistor, or connect the LEDs in series.",
      },
      {
        question: "What happens if I use an LED without a resistor?",
        answer:
          "Above its forward voltage, the current through an LED rises very quickly. Without a resistor or a constant-current driver, it can overheat and burn out, and it can also damage a microcontroller pin.",
      },
    ],
  },
  "ohms-law": {
    title: "Ohm's Law Calculator – Voltage, Current, Resistance, Power",
    intro:
      "Enter any two of voltage, current, resistance, and power, and this calculator works out the other two. It accepts SI prefixes such as 4.7k, 20m, and 100µ and shows the formula it used. All twelve formulas are listed at the bottom.",
    steps: [
      "Type two known values, for example 12 for voltage and 470 for resistance.",
      "Read the two calculated values and their formulas.",
      "To change what is calculated, click Use as input on a result. The two most recent inputs are used.",
      "Click Clear all to start again.",
    ],
    faq: [
      {
        question: "What is Ohm's law?",
        answer:
          "Ohm's law says that voltage equals current times resistance: V = I × R. If you know two of them, you can find the third: I = V / R and R = V / I.",
      },
      {
        question: "How do I calculate watts from volts and amps?",
        answer:
          "Multiply them: P = V × I. For example, 12 V at 2 A is 24 W. If you know the resistance instead, use P = V² / R or P = I² × R.",
      },
      {
        question: "How do I enter milliamps or kilohms?",
        answer:
          "Add the prefix after the number: 20m is 20 mA in the current field and 4.7k is 4.7 kΩ in the resistance field. Lowercase m means milli and uppercase M means mega.",
      },
      {
        question: "Does Ohm's law work for AC?",
        answer:
          "For purely resistive loads such as heaters, yes, if you use RMS values. With motors, coils, or capacitors you need impedance and power factor, which this calculator does not include.",
      },
    ],
  },
  "pcb-trace": {
    title: "PCB Trace Width Calculator – IPC-2221 Current Capacity",
    intro:
      "This calculator uses the IPC-2221 formula to find the minimum width of a PCB trace for a given current, or the maximum current for a given width. It shows results for external and internal layers together. If you enter a trace length, it also gives the resistance, voltage drop, and power loss.",
    steps: [
      "Choose Find width or Find max current.",
      "Enter the current in amps, or the trace width in mm or mil.",
      "Set the Copper weight (0.5 to 4 oz/ft²), the allowed Temp rise, and the Ambient temperature.",
      "Enter the trace length if you want the resistance, voltage drop, and power loss.",
      "Compare the External layer and Internal layer results.",
    ],
    faq: [
      {
        question: "How wide should a PCB trace be for 1 amp?",
        answer:
          "With 1 oz copper and a 10 °C temperature rise, IPC-2221 gives about 0.3 mm (12 mil) on an external layer and about 0.78 mm (31 mil) on an internal layer. Make it wider if you have space.",
      },
      {
        question: "Why do internal traces need to be wider?",
        answer:
          "The IPC-2221 formula assumes that inner layers lose heat less easily than outer layers, so it allows only half the current for the same copper cross-section.",
      },
      {
        question: "What temperature rise should I use?",
        answer:
          "10 °C is a common, careful choice, and 20 °C is often acceptable. The rise is added to the ambient temperature, so check that the total is safe for the board and nearby parts.",
      },
      {
        question: "What is the difference between IPC-2221 and IPC-2152?",
        answer:
          "IPC-2221 uses a simple formula based on old test data. IPC-2152 is newer and considers things such as board thickness, nearby copper planes, and material. This calculator uses IPC-2221, so treat the result as a starting point, and above 35 A check it another way.",
      },
    ],
  },
  "resistor-color-code": {
    title: "Resistor Color Code Calculator – 4-Band and 5-Band",
    intro:
      "This calculator turns resistor color bands into ohms, and turns a resistance into color bands. It supports 4-band and 5-band resistors and shows the tolerance and the lowest and highest value it allows. A drawing of the resistor changes as you pick colors, and a table lists what each color means.",
    steps: [
      "Choose 4-Band or 5-Band.",
      "Click the color of each band under Color Bands, starting from the end opposite the tolerance band.",
      "Read the resistance, tolerance, and range.",
      "To go the other way, type a value such as 4.7k, 220, 1M, or 4k7 under Resistance Value and the bands change to match.",
    ],
    faq: [
      {
        question: "How do I read a 4-band resistor?",
        answer:
          "The first two bands are digits, the third is the multiplier, and the fourth is the tolerance. Yellow, violet, red, gold is 47 × 100 = 4,700 Ω, or 4.7 kΩ, ±5%.",
      },
      {
        question: "Which end of the resistor do I start from?",
        answer:
          "The tolerance band is usually a little apart from the others and goes on the right. Gold and silver are never the first band. If you are not sure, measure the resistor with a multimeter.",
      },
      {
        question: "What is the difference between 4-band and 5-band resistors?",
        answer:
          "A 5-band resistor has three digits instead of two, so it can show more exact values such as 4.99 kΩ. It is common on resistors with 1% tolerance or better. In 4-band mode this calculator rounds a typed value to two digits.",
      },
      {
        question: "What are the color codes for 220 ohm, 1k, and 10k resistors?",
        answer:
          "With 4 bands and 5% tolerance: 220 Ω is red, red, brown, gold. 1 kΩ is brown, black, red, gold. 10 kΩ is brown, black, orange, gold.",
      },
    ],
  },
  "voltage-divider": {
    title: "Voltage Divider Calculator – Vout, R2 and Resistor Pairs",
    intro:
      "This calculator finds the output voltage of two resistors in series, with or without a load. It can also find R2 for a target voltage, or suggest up to 12 pairs of standard resistors that come closest to it. It shows the divider current, the power in each resistor, and the output impedance.",
    steps: [
      "Choose Find Vout, Find R2, or Suggest R1/R2 Pairs.",
      "Enter Vin and the resistor values, or the Target Vout. Prefixes such as 10k work.",
      "In Find Vout, add a Load to see how much it pulls the voltage down.",
      "For pairs, choose the E-Series and the smallest and largest total resistance, then click Use on a pair to open it in Find Vout.",
    ],
    faq: [
      {
        question: "What is the voltage divider formula?",
        answer:
          "Vout = Vin × R2 / (R1 + R2), where R1 is connected to Vin and R2 to ground. With 12 V, 10 kΩ, and 3.9 kΩ the output is about 3.37 V.",
      },
      {
        question: "How do I convert 5V to 3.3V with resistors?",
        answer:
          "Use R1 = 10 kΩ and R2 = 20 kΩ, which gives 3.33 V. This works for a slow signal, such as a 5 V output going to a 3.3 V input. For fast signals use lower values or a level shifter.",
      },
      {
        question: "Can I use a voltage divider to power a device?",
        answer:
          "Usually not. The output voltage drops when the device draws current, and it changes with the load. Use a voltage regulator for power, and a divider for signals and measurements.",
      },
      {
        question: "What resistor values should I use for an ADC input?",
        answer:
          "A total of 10 kΩ to 100 kΩ is common. Higher values save power but raise the output impedance, which can make ADC readings wrong. Check the maximum source impedance in the datasheet, and add a small capacitor across R2 if you need high values.",
      },
    ],
  },
};
