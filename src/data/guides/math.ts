import { privacyAnswer, type ToolGuide } from "./types.ts";

export const mathGuides: Record<string, ToolGuide> = {
  calculator: {
    title: "Online Calculator – Basic, Scientific, and Programmer",
    intro:
      "A calculator with three modes. Basic is for everyday sums, Scientific adds trigonometry, logarithms, powers, roots, factorials, and memory, and Programmer works in HEX, DEC, OCT, and BIN with bitwise operations. You can type on your keyboard, and recent results stay in the History list until you leave the page.",
    steps: [
      "Choose basic, scientific, or programmer.",
      "Enter the calculation with the buttons or your keyboard. Enter calculates, Backspace deletes, and Escape clears.",
      "In scientific mode, enter a number and then select a function such as sin. Use the deg button to switch between degrees and radians.",
      "Select a line in History to use its result again.",
    ],
    faq: [
      { question: "Why is sin(30) not 0.5?", answer: "The calculator is probably in radians. Select the rad button in scientific mode to switch to deg. In degrees, sin(30) is 0.5." },
      { question: "How do I calculate a percentage?", answer: "Divide by 100: for 15% of 80, enter 80*15/100. The % button gives the remainder of a division, so 10%3 is 1." },
      { question: "What is the difference between log and ln?", answer: "log uses base 10 and ln uses base e, about 2.71828. For example, log(100) is 2 and ln(100) is about 4.605." },
      { question: "How large can numbers be in programmer mode?", answer: "Bitwise operations use 32 bits, and their results are shown as unsigned numbers. The largest value is FFFFFFFF, or 4294967295." },
    ],
  },
  "financial-calculator": {
    title: "Financial Calculator – Net Salary, Mortgage, and Savings",
    intro:
      "Six calculators in one: net salary, loan or mortgage, compound interest, savings goal, return on investment, and retirement. The salary tab has 2026 and 2027 tax presets for the Netherlands, the USA, the UK, Germany, and Türkiye, and you can edit the brackets. Results are estimates, not financial or tax advice.",
    steps: [
      "Choose a tab, such as Salary or “Loan / Mortgage”.",
      "Enter your numbers. The result updates while you type.",
      "For a salary, choose the country and tax year, then enter hourly, monthly, or yearly gross pay.",
      "Open the amortization schedule or the year-by-year breakdown to see the details.",
    ],
    faq: [
      { question: "How accurate is the net salary?", answer: "It is an estimate for a common case, such as a single person in the USA or Germany. State tax, church tax, and personal deductions are not included. Read the note under the preset for what it covers." },
      { question: "What is the difference between an annuity and a linear mortgage?", answer: "With an annuity mortgage you pay the same amount each month. With a linear mortgage you repay the same part of the loan each month, so payments start higher, then fall, and you pay less interest in total." },
      { question: "How much do extra mortgage payments save?", answer: "Enter an amount in “Extra monthly payment”. The tool shows the new payoff time and the interest saved. Some lenders charge a fee for extra payments, which is not included." },
      { question: "Are my financial details uploaded?", answer: privacyAnswer },
    ],
  },
  "graph-plotter": {
    title: "Graph Plotter – Plot Math Functions Online",
    intro:
      "Draw graphs of functions such as x^2, sin(x), or e^(-x^2). You can plot several functions together, show the derivative of each one, move and zoom the view, and read coordinates by pointing at a curve. Save the graph as a PNG image when you are done.",
    steps: [
      "Type a function of x, or choose one from Presets.",
      "Select “+ Add” to plot another function. Select f' to show the derivative.",
      "Drag to move the view, and scroll or pinch to zoom. Point at a curve to read its coordinates.",
      "Select “Export PNG” to save the graph, or “Reset View” to go back.",
    ],
    faq: [
      { question: "How do I plot a natural logarithm?", answer: "Use ln(x) or log(x). Both are the natural logarithm here. Use log10(x) for base 10 and log2(x) for base 2." },
      { question: "Does it use degrees or radians?", answer: "Radians. To plot in degrees, convert inside the function: sin(x * pi / 180)." },
      { question: "Can it plot equations such as x^2 + y^2 = 1?", answer: "Not directly. Each line must be a function of x. Plot a circle as two functions: sqrt(1 - x^2) and -sqrt(1 - x^2)." },
      { question: "Are my functions uploaded?", answer: privacyAnswer },
    ],
  },
  "matrix-calculator": {
    title: "Matrix Calculator – Inverse, Determinant, RREF, Eigenvalues",
    intro:
      "Calculate with matrices up to 12 × 12. Add, subtract, and multiply, or find the transpose, inverse, determinant, trace, and rank. The tool also does RREF with the row operations, LU and QR decomposition, eigenvalues, and systems of equations. Cells accept expressions such as 1/3 or sqrt(2).",
    steps: [
      "Choose an operation, such as A · B, A⁻¹, or RREF.",
      "Set the rows and columns and fill in the cells, or select Paste to insert a table from the clipboard.",
      "Keep “Exact (fractions)” on for fractions, or turn it off for decimals.",
      "Select Compute and view the result as Pretty, LaTeX, CSV, or Table.",
    ],
    faq: [
      { question: "Why can't my matrix be inverted?", answer: "Only square matrices with a determinant other than 0 have an inverse. If the determinant is 0, the rows are not independent." },
      { question: "When can I multiply two matrices?", answer: "The number of columns of A must equal the number of rows of B. A 2 × 3 matrix times a 3 × 4 matrix gives a 2 × 4 matrix. The order matters: A · B is usually not B · A." },
      { question: "How do I solve a system of linear equations?", answer: "Choose A·x = b, enter the coefficients in Matrix A and the right-hand sides in Vector b. A must be square. For other systems, put everything in one matrix and use RREF." },
      { question: "Why does QR show decimals?", answer: "QR and eigenvalues need square roots, which usually cannot be written as fractions. These two results are always decimals, also when “Exact (fractions)” is on." },
    ],
  },
};
