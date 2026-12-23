/** Every string ChartFrame renders itself; pass a partial set to translate. */
export interface ChartLabels {
  /** Button that swaps the plot for the data table. */
  showData: string;
  /** Button that swaps the data table back for the plot. */
  showChart: string;
}

export const defaultChartLabels: ChartLabels = {
  showData: 'Show data',
  showChart: 'Show chart',
};
