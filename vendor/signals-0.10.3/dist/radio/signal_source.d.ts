import { SampleBlock } from "./sample_block.js";
/** Interface for a sample source. */
export interface SignalSource<ParameterKey extends string = string> {
    /**
     * Sets the wanted sample rate for the source.
     * Returns the requested sample rate.
     * This function should be called before start.
     */
    setSampleRate(sampleRate: number): Promise<number>;
    /**
     * Sets the center frequency the source listens on.
     * Returns the requested center frequency.
     */
    setCenterFrequency(freq: number): Promise<number>;
    /**
     * Sets the value of a parameter.
     * Returns the actual value, or void if the parameter does not exist.
     */
    setParameter<V>(parameter: ParameterKey, value: V): Promise<V | void>;
    /**
     * Prepares the source to start streaming samples.
     * You must call this function before you start reading samples.
     */
    startReceiving(): Promise<void>;
    /**
     * Reads the given number of samples.
     *
     * You may have several readSamples calls in flight,
     * and their promises will be resolved in the same order that they were issued.
     */
    readSamples(length: number): Promise<SampleBlock>;
    /** Shuts down the signal source. */
    close(): Promise<void>;
}
/** Interface for classes that return SignalSource instances. */
export interface SignalSourceProvider {
    /** Returns a signal source. */
    get(): Promise<SignalSource>;
}
//# sourceMappingURL=signal_source.d.ts.map